"""Keyword mode: the same two tools without a model.

Used for the tester's own briefs when there's no API key or ?simulate=seeded is set.
Labelled "Keyword match only (no AI)" in the UI. Never used in place of a refused or timed-out run.
"""

import re

from sqlalchemy.orm import Session

from agent import WORD_RE, get_engagement, plural, search_project_library

STOP = set(
    """a about after all also an and any are as at be been before but by can could do does each every
    for from get got has have how if in into is it its just like make many may more most must need needs
    new no not of on one only or other our out over own per should so some such than that the their them
    then there these they this to too two up us use used very want wants was we were what when where which
    while who will with would year years you your app apps website site web team today week weeks day days
    able help like id""".split()
)

PROVIDERS = ("stripe", "mollie", "adyen", "paypal", "paddle", "braintree", "klarna")
MONTHS = (
    "january february march april may june july august september october november december "
    "jan feb mar apr jun jul aug sep sept oct nov dec spring summer autumn fall winter q1 q2 q3 q4 week weeks"
).split()
DATE_RE = re.compile(r"\b(20\d\d-\d\d-\d\d|\d{1,2}[./]\d{1,2}[./]\d{2,4}|20\d\d)\b")
SENTENCE_RE = re.compile(r"(?<=[.!?])\s+")


def _stem(word: str) -> str:
    w = word.lower()
    for suffix in ("ing", "ed", "es", "s"):
        if len(w) > 4 and w.endswith(suffix):
            return w[: -len(suffix)]
    return w


def keywords(textval: str) -> list[str]:
    out: list[str] = []
    for w in WORD_RE.findall(textval):
        lw = w.lower()
        if len(lw) < 3 or lw in STOP or lw.isdigit():
            continue
        if lw not in out:
            out.append(lw)
    return out


def _project_words(rec: dict) -> set[str]:
    blob = " ".join(
        [rec["title"], rec["summary"], rec.get("client_type") or "", " ".join(rec["capabilities"]), " ".join(rec["integrations"])]
    )
    return {_stem(w) for w in WORD_RE.findall(blob)}


def _questions(title: str, brief: str, budget: str) -> list[dict]:
    low = f"{title} {brief}".lower()
    qs = []
    if re.search(r"\b(payment|payments|billing|billed|pay|invoice|invoices|checkout)\b", low) and not any(p in low for p in PROVIDERS):
        qs.append({"text": "Which payment provider do you use today?", "reason": "The brief mentions payments but doesn't name a provider."})
    if not budget.strip():
        qs.append({"text": "What budget range do you have in mind?", "reason": "The brief doesn't state a budget."})
    words = set(WORD_RE.findall(low))
    if not (words & set(MONTHS)) and not DATE_RE.search(low):
        qs.append({"text": "When do you need this live?", "reason": "The brief doesn't name a date or month."})
    return qs


def run_keyword(db: Session, workspace_id: str, title: str, brief: str, budget: str) -> dict:
    kws = keywords(f"{title} {brief}")
    query = " ".join(kws[:12])
    tool_calls = []
    found = search_project_library(db, workspace_id, query) if query else []
    tool_calls.append({"tool": "search_project_library", "input": query, "result": plural(len(found), "result")})

    brief_stems = {_stem(w) for w in kws}
    matches = []
    for cand in found:
        if len(matches) >= 3:
            break
        rec = get_engagement(db, workspace_id, cand["id"])
        tool_calls.append({"tool": "get_engagement", "input": cand["id"], "result": "found" if rec else "not found"})
        if not rec:
            continue
        shared = [w for w in kws if _stem(w) in _project_words(rec)]
        if len(shared) < 2 or cand["score"] <= 0:
            continue
        matches.append(
            {
                "project_id": rec["id"],
                "why": f"Shares these words with the brief: {', '.join(shared[:6])}.",
                "_words": _project_words(rec),
            }
        )

    sentences = [s.strip() for s in SENTENCE_RE.split(brief.strip()) if s.strip()][:5]
    requirements = []
    for s in sentences:
        s_stems = {_stem(w) for w in keywords(s)}
        covered = [m["project_id"] for m in matches if len(s_stems & m["_words"]) >= 2]
        requirements.append({"text": s[:300], "covered_by": covered})
    for m in matches:
        m.pop("_words", None)

    del brief_stems
    return {
        "mode": "keyword",
        "requirements": requirements,
        "candidate_matches": matches,
        "fetched_ids": [m["project_id"] for m in matches],
        "no_match_note": "",
        "questions": _questions(title, brief, budget),
        "tool_calls": tool_calls,
        "model_calls": 0,
    }
