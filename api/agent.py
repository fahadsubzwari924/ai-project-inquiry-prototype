"""The AI agent: two tools over this workspace's project library, and the tool loop.

Tools (both always filter on workspace_id):
- search_project_library(query): PostgreSQL full-text search, top 5 (id, title, one-line summary)
- get_engagement(project_id): the full record, or "not found"
"""

import json
import os
import re
import time
from typing import Callable

from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from models import Project

AI_MODEL = os.getenv("AI_MODEL", "claude-sonnet-5-5")
MAX_OUTPUT_TOKENS = 2000
MAX_TOOL_ROUNDS = 6
CALL_TIMEOUT_S = 30.0
RUN_TIMEOUT_S = 60.0
MAX_MATCHES = 3

WORD_RE = re.compile(r"[A-Za-z0-9]+")


class RunTimeout(Exception):
    pass


class RunFailed(Exception):
    pass


# ---------------------------------------------------------------- tools


def _tsquery(query: str) -> str:
    words = [w.lower() for w in WORD_RE.findall(query) if len(w) >= 2][:30]
    return " | ".join(dict.fromkeys(words))


def search_project_library(db: Session, workspace_id: str, query: str) -> list[dict]:
    q = _tsquery(query)
    if not q:
        return []
    rows = db.execute(
        text(
            """
            SELECT id, title, summary, ts_rank(doc, query) AS score
            FROM (
              SELECT id, title, summary,
                     to_tsvector('english', title || ' ' || summary || ' ' || client_type || ' ' ||
                                 coalesce(capabilities::text, '') || ' ' || coalesce(integrations::text, '')) AS doc
              FROM projects WHERE workspace_id = :ws
            ) p, to_tsquery('english', :q) query
            WHERE doc @@ query
            ORDER BY score DESC, id
            LIMIT 5
            """
        ),
        {"ws": workspace_id, "q": q},
    ).all()
    return [
        {"id": r.id, "title": r.title, "summary": r.summary.split(". ")[0].rstrip(".") + ".", "score": float(r.score)}
        for r in rows
    ]


def project_dict(p: Project) -> dict:
    return {
        "id": p.id,
        "title": p.title,
        "client_type": p.client_type,
        "finished_on": p.finished_on,
        "summary": p.summary,
        "capabilities": p.capabilities or [],
        "integrations": p.integrations or [],
        "lesson": p.lesson,
    }


def get_engagement(db: Session, workspace_id: str, project_id: str) -> dict | None:
    p = db.scalar(select(Project).where(Project.workspace_id == workspace_id, Project.id == project_id.strip()))
    return project_dict(p) if p else None


def plural(n: int, word: str) -> str:
    return f"{n} {word}" if n == 1 else f"{n} {word}s"


# ---------------------------------------------------------------- model output


class OutRequirement(BaseModel):
    text: str = Field(max_length=400)
    covered_by: list[str] = []


class OutMatch(BaseModel):
    project_id: str
    why: str = Field(max_length=600)


class OutQuestion(BaseModel):
    text: str
    reason: str = ""


class AgentOutput(BaseModel):
    requirements: list[OutRequirement] = []
    matches: list[OutMatch] = []
    no_match_note: str = ""
    questions: list[OutQuestion] = []


TOOLS = [
    {
        "name": "search_project_library",
        "description": (
            "Full-text search over the team's past projects (title, summary, capabilities, integrations). "
            "Returns up to 5 projects with id, title and a one-line summary. Use a few keywords, not a sentence."
        ),
        "input_schema": {
            "type": "object",
            "properties": {"query": {"type": "string", "description": "Keywords, for example 'subscription billing failed payments'"}},
            "required": ["query"],
        },
    },
    {
        "name": "get_engagement",
        "description": "Get the full record of one past project by its ID (for example PRJ-014). Answers 'not found' for unknown IDs.",
        "input_schema": {
            "type": "object",
            "properties": {"project_id": {"type": "string"}},
            "required": ["project_id"],
        },
    },
]

SYSTEM = """You help a services team decide which project inquiries to pursue.
For the brief you get:
1. Extract what the client is asking for as short requirements (3 to 6), in plain words.
2. Search the team's project library with search_project_library (short keyword queries), then read each candidate with get_engagement before you suggest it. Only suggest projects you fetched with get_engagement in this conversation.
3. Suggest at most 3 past projects that are clearly relevant. If nothing fits, suggest none and say which project came closest and why it doesn't fit, in one sentence (no_match_note).
4. List open questions the team should ask before quoting: facts the brief leaves out (for example the payment provider, the budget, the deadline, named systems). Each question gets a one-sentence reason that starts with "The brief".
Write for a reviewer: short, specific, no hype. Never invent project IDs.
Your final answer is ONLY a JSON object, no prose and no code fence:
{"requirements":[{"text":"...","covered_by":["PRJ-014"]}],
 "matches":[{"project_id":"PRJ-014","why":"One sentence: what that project did that this brief needs."}],
 "no_match_note":"",
 "questions":[{"text":"...?","reason":"The brief ..."}]}"""


def _parse_output(raw: str) -> AgentOutput:
    start, end = raw.find("{"), raw.rfind("}")
    if start < 0 or end <= start:
        raise RunFailed("The model's answer had no JSON.")
    try:
        return AgentOutput.model_validate(json.loads(raw[start : end + 1]))
    except (json.JSONDecodeError, ValidationError) as exc:
        raise RunFailed(f"The model's answer didn't match the schema: {type(exc).__name__}") from exc


def run_agent(
    db: Session,
    workspace_id: str,
    brief_id: str,
    title: str,
    brief_text: str,
    on_first_model_call: Callable[[], None],
) -> dict:
    """Run the tool loop. Returns a raw result dict (before the match rules)."""
    import anthropic

    client = anthropic.Anthropic(max_retries=0)
    started = time.monotonic()
    tool_calls: list[dict] = []
    fetched_ids: set[str] = set()
    model_calls = 0
    messages: list[dict] = [
        {
            "role": "user",
            "content": f"Inquiry {brief_id}: {title}\n\n<brief>\n{brief_text}\n</brief>",
        }
    ]
    tool_rounds = 0
    while True:
        remaining = RUN_TIMEOUT_S - (time.monotonic() - started)
        if remaining <= 1:
            raise RunTimeout()
        final_round = tool_rounds >= MAX_TOOL_ROUNDS
        kwargs = {}
        if final_round:
            kwargs["tool_choice"] = {"type": "none"}
        if model_calls == 0:
            on_first_model_call()
        try:
            resp = client.messages.create(
                model=AI_MODEL,
                max_tokens=MAX_OUTPUT_TOKENS,
                system=SYSTEM,
                tools=TOOLS,
                messages=messages,
                timeout=min(CALL_TIMEOUT_S, remaining),
                **kwargs,
            )
        except anthropic.APITimeoutError as exc:
            raise RunTimeout() from exc
        except anthropic.APIError as exc:
            raise RunFailed(type(exc).__name__) from exc
        model_calls += 1

        if resp.stop_reason == "tool_use" and not final_round:
            tool_rounds += 1
            results = []
            for block in resp.content:
                if block.type != "tool_use":
                    continue
                args = block.input if isinstance(block.input, dict) else {}
                if block.name == "search_project_library":
                    query = str(args.get("query", ""))[:200]
                    found = search_project_library(db, workspace_id, query)
                    tool_calls.append({"tool": block.name, "input": query, "result": plural(len(found), "result")})
                    payload = [{k: v for k, v in f.items() if k != "score"} for f in found]
                elif block.name == "get_engagement":
                    pid = str(args.get("project_id", ""))[:40].strip()
                    rec = get_engagement(db, workspace_id, pid)
                    tool_calls.append({"tool": block.name, "input": pid, "result": "found" if rec else "not found"})
                    if rec:
                        fetched_ids.add(rec["id"])
                    payload = rec or {"error": "not found"}
                else:
                    payload = {"error": "unknown tool"}
                results.append({"type": "tool_result", "tool_use_id": block.id, "content": json.dumps(payload)})
            if tool_rounds >= MAX_TOOL_ROUNDS:
                results.append({"type": "text", "text": "That was the last tool round. Answer now with the JSON object only."})
            messages.append({"role": "assistant", "content": resp.content})
            messages.append({"role": "user", "content": results})
            continue

        raw = "".join(getattr(b, "text", "") for b in resp.content if b.type == "text")
        out = _parse_output(raw)
        return {
            "mode": "ai",
            "requirements": [
                {"text": r.text.strip()[:300], "covered_by": [c.strip() for c in r.covered_by][:5]} for r in out.requirements[:8]
            ],
            "candidate_matches": [{"project_id": m.project_id.strip(), "why": m.why.strip()} for m in out.matches],
            "fetched_ids": sorted(fetched_ids),
            "no_match_note": out.no_match_note.strip()[:300],
            "questions": [
                {"text": q.text.strip()[:300], "reason": q.reason.strip()[:300]} for q in out.questions[:6] if q.text.strip()
            ],
            "tool_calls": tool_calls,
            "model_calls": model_calls,
        }
