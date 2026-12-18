"""Shared helpers: workspace lookup, brief serialisation, match rules, question merge."""

import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, Request
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from limits import WORKSPACE_PER_DAY, runs_left
from models import Brief, BriefImport, Project, Question, Workspace
from seed import seed_workspace

MAX_BRIEFS = 50
MAX_PROJECTS = 50
MAX_QUESTIONS = 20
UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")

CHIP = {
    "Analysed": "Ready to review",
    "No match": "No match",
    "Timed out": "Run timed out",
    "Failed": "Run failed",
    "Not analysed": "Not analysed",
    "Brief changed": "Brief changed",
}
LABEL = {"sample": "Sample AI output", "keyword": "Keyword match only (no AI)", "ai": "AI analysis"}


def today() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def new_token() -> str:
    return "bd_imp_" + secrets.token_hex(12)


def ws_id(request: Request) -> str:
    wid = getattr(request.state, "ws_id", None)
    if not wid:
        raise HTTPException(status_code=401, detail="No workspace. Reload the page.")
    return wid


def resolve_workspace(db: Session, cookie_value: str | None) -> tuple[str, bool]:
    """Return (workspace_id, created). Creates and seeds a workspace when the cookie is missing or unknown."""
    now = datetime.now(timezone.utc)
    if cookie_value and UUID_RE.match(cookie_value):
        ws = db.get(Workspace, cookie_value)
        if ws:
            if ws.last_seen_at < now - timedelta(minutes=10):
                ws.last_seen_at = now
                db.commit()
            return ws.id, False
    wid = str(uuid.uuid4())
    db.add(Workspace(id=wid, import_token=new_token(), created_at=now, last_seen_at=now))
    db.flush()
    seed_workspace(db, wid)
    db.commit()
    return wid, True


def workspace_exists(db: Session, cookie_value: str | None) -> bool:
    return bool(cookie_value and UUID_RE.match(cookie_value) and db.get(Workspace, cookie_value))


def delete_stale_workspaces(db: Session) -> int:
    cutoff = datetime.now(timezone.utc) - timedelta(days=7)
    res = db.execute(delete(Workspace).where(Workspace.last_seen_at < cutoff))
    return res.rowcount or 0


def chip(b: Brief) -> str:
    if b.decision in ("Follow up", "Passed"):
        return b.decision
    return CHIP.get(b.run_status, b.run_status)


def get_brief_or_404(db: Session, wid: str, brief_id: str) -> Brief:
    b = db.scalar(select(Brief).where(Brief.workspace_id == wid, Brief.id == brief_id))
    if not b:
        raise HTTPException(status_code=404, detail="We couldn't find that brief in this workspace.")
    return b


def project_ids(db: Session, wid: str) -> dict[str, str]:
    rows = db.execute(select(Project.id, Project.title).where(Project.workspace_id == wid)).all()
    return {r.id: r.title for r in rows}


def brief_summary(b: Brief) -> dict:
    return {
        "id": b.id,
        "received_at": b.received_at,
        "client_type": b.client_type,
        "title": b.title,
        "budget": b.budget,
        "run_status": b.run_status,
        "decision": b.decision,
        "chip": chip(b),
        "match_count": len((b.analysis or {}).get("matches", [])),
    }


def brief_detail(db: Session, b: Brief) -> dict:
    projects = project_ids(db, b.workspace_id)
    analysis = None
    if b.analysis:
        a = b.analysis
        analysis = {
            "mode": a.get("mode", "sample"),
            "label": LABEL.get(a.get("mode", "sample"), "AI analysis"),
            "requirements": a.get("requirements", []),
            "matches": [
                {
                    "project_id": m["project_id"],
                    "why": m["why"],
                    "title": projects.get(m["project_id"]),
                    "deleted": m["project_id"] not in projects,
                }
                for m in a.get("matches", [])
            ],
            "no_match_note": a.get("no_match_note", ""),
            "dropped_ids": a.get("dropped_ids", []),
            "tool_calls": a.get("tool_calls", []),
            "finished_on": a.get("finished_on") or b.run_status_at,
        }
    questions = db.scalars(
        select(Question).where(Question.workspace_id == b.workspace_id, Question.brief_id == b.id).order_by(Question.position, Question.id)
    ).all()
    imports = db.scalars(
        select(BriefImport).where(BriefImport.workspace_id == b.workspace_id, BriefImport.brief_id == b.id).order_by(BriefImport.id)
    ).all()
    return {
        **brief_summary(b),
        "source": b.source,
        "brief_text": b.brief_text,
        "run_status_at": b.run_status_at,
        "is_sample": bool(b.sample_text and b.sample_text == b.brief_text),
        "running": b.running_since is not None and b.running_since > datetime.now(timezone.utc) - timedelta(minutes=2),
        "analysis": analysis,
        "questions": [{"id": q.id, "text": q.text, "reason": q.reason, "origin": q.origin} for q in questions],
        "imports": [{"source": i.source, "imported_on": i.imported_on, "outcome": i.outcome} for i in imports],
        "runs_left": runs_left(db, b.workspace_id),
        "runs_limit": WORKSPACE_PER_DAY,
    }


def finalize_result(db: Session, wid: str, raw: dict) -> dict:
    """Match rules: at most 3; a match is kept only if its project exists in this workspace and the
    agent fetched it with get_engagement in this run. Links are built from IDs by the web."""
    library = project_ids(db, wid)
    fetched = set(raw.get("fetched_ids", []))
    kept, dropped = [], []
    for m in raw.get("candidate_matches", []):
        pid = m["project_id"]
        if pid in library and pid in fetched and len(kept) < 3 and pid not in {k["project_id"] for k in kept}:
            kept.append({"project_id": pid, "why": m["why"]})
        elif pid not in library and pid not in dropped:
            dropped.append(pid)
    kept_ids = {k["project_id"] for k in kept}
    reqs = [{"text": r["text"], "covered_by": [c for c in r.get("covered_by", []) if c in kept_ids]} for r in raw.get("requirements", [])]
    return {
        "mode": raw["mode"],
        "requirements": reqs,
        "matches": kept,
        "no_match_note": raw.get("no_match_note", "") if not kept else "",
        "dropped_ids": dropped,
        "tool_calls": raw.get("tool_calls", []),
        "questions": raw.get("questions", []),
        "model_calls": raw.get("model_calls", 0),
        "finished_on": today(),
    }


def apply_result(db: Session, b: Brief, result: dict) -> None:
    """Store a finished run on the brief. Replaces only "From AI" questions; reviewer questions are
    kept and listed first. The decision is never changed by a run."""
    b.analysis = {k: v for k, v in result.items() if k != "questions"}
    b.run_status = "Analysed" if result["matches"] else "No match"
    b.run_status_at = today()
    existing = db.scalars(
        select(Question).where(Question.workspace_id == b.workspace_id, Question.brief_id == b.id).order_by(Question.position, Question.id)
    ).all()
    kept = [q for q in existing if q.origin in ("edited", "added")]
    for q in existing:
        if q.origin == "ai":
            db.delete(q)
    for i, q in enumerate(kept):
        q.position = i
    seen = {q.text.strip().lower() for q in kept}
    pos = len(kept)
    for q in result.get("questions", []):
        if q["text"].strip().lower() in seen or pos >= MAX_QUESTIONS:
            continue
        seen.add(q["text"].strip().lower())
        db.add(Question(workspace_id=b.workspace_id, brief_id=b.id, text=q["text"][:300], reason=q.get("reason", "")[:300], origin="ai", position=pos))
        pos += 1


def count_briefs(db: Session, wid: str) -> int:
    return db.scalar(select(func.count()).select_from(Brief).where(Brief.workspace_id == wid)) or 0


def count_projects(db: Session, wid: str) -> int:
    return db.scalar(select(func.count()).select_from(Project).where(Project.workspace_id == wid)) or 0


def next_number_id(ids: list[str], prefix: str, start: int, width: int = 0) -> str:
    best = start
    for i in ids:
        m = re.match(rf"^{re.escape(prefix)}(\d+)$", i)
        if m:
            best = max(best, int(m.group(1)))
    n = best + 1
    return f"{prefix}{str(n).zfill(width) if width else n}"


def clean(value: object) -> str:
    return value.strip() if isinstance(value, str) else ""
