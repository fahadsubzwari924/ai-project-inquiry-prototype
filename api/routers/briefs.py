"""Briefs: list, add, read, delete, decision, questions."""

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from common import (
    MAX_BRIEFS,
    MAX_QUESTIONS,
    brief_detail,
    brief_summary,
    clean,
    count_briefs,
    get_brief_or_404,
    next_number_id,
    today,
    ws_id,
)
from db import get_db
from limits import WORKSPACE_PER_DAY, runs_left
from models import Brief, BriefImport, Question
from schemas import BriefIn, DecisionIn, QuestionIn
from simulate import apply_slow_error

router = APIRouter(prefix="/api/briefs")


def bad(message: str, errors: dict | None = None):
    raise HTTPException(status_code=400, detail={"message": message, "errors": errors or {}})


@router.get("")
def list_briefs(request: Request, db: Session = Depends(get_db)):
    apply_slow_error(request, "Couldn't load inquiries. Please try again.")
    wid = ws_id(request)
    rows = db.scalars(select(Brief).where(Brief.workspace_id == wid).order_by(Brief.received_at, Brief.id)).all()
    return {
        "briefs": [brief_summary(b) for b in rows],
        "runs_left": runs_left(db, wid),
        "runs_limit": WORKSPACE_PER_DAY,
    }


@router.post("", status_code=201)
def add_brief(body: BriefIn, request: Request, db: Session = Depends(get_db)):
    wid = ws_id(request)
    title, client_type, budget, text = clean(body.title), clean(body.client_type), clean(body.budget), clean(body.brief)
    errors = {}
    if not title:
        errors["title"] = "Title is required"
    elif len(title) > 200:
        errors["title"] = "Titles can be up to 200 characters."
    if len(client_type) > 120:
        errors["client_type"] = "Client type can be up to 120 characters."
    if len(budget) > 60:
        errors["budget"] = "Budget can be up to 60 characters."
    if not text:
        errors["brief"] = "Brief is required"
    elif len(text) > 6000:
        errors["brief"] = "Briefs can be up to 6,000 characters."
    if errors:
        bad(next(iter(errors.values())), errors)
    if count_briefs(db, wid) >= MAX_BRIEFS:
        bad("This workspace holds up to 50 briefs. Delete some or reset the demo.")
    ids = list(db.scalars(select(Brief.id).where(Brief.workspace_id == wid)).all())
    new_id = next_number_id(ids, "INQ-", 2000)
    b = Brief(
        workspace_id=wid,
        id=new_id,
        received_at=today(),
        source="Added in app",
        client_type=client_type,
        title=title,
        budget=budget,
        brief_text=text,
        run_status="Not analysed",
        decision="Open",
    )
    db.add(b)
    db.flush()
    db.add(BriefImport(workspace_id=wid, brief_id=new_id, source="Added in app", imported_on=today(), outcome="added"))
    db.commit()
    return brief_detail(db, b)


@router.get("/{brief_id}")
def get_brief(brief_id: str, request: Request, db: Session = Depends(get_db)):
    apply_slow_error(request, "Couldn't load this brief. Please try again.")
    b = get_brief_or_404(db, ws_id(request), brief_id)
    return brief_detail(db, b)


@router.delete("/{brief_id}")
def delete_brief(brief_id: str, request: Request, db: Session = Depends(get_db)):
    b = get_brief_or_404(db, ws_id(request), brief_id)
    db.delete(b)
    db.commit()
    return {"deleted": brief_id}


@router.patch("/{brief_id}")
def set_decision(brief_id: str, body: DecisionIn, request: Request, db: Session = Depends(get_db)):
    b = get_brief_or_404(db, ws_id(request), brief_id)
    if body.decision not in ("Open", "Follow up", "Passed"):
        bad("Decision must be Open, Follow up or Passed.")
    b.decision = body.decision
    db.commit()
    return brief_detail(db, b)


def _question_text(value: object) -> str:
    text = clean(value)
    if not text:
        bad("Question can't be empty", {"text": "Question can't be empty"})
    if len(text) > 300:
        bad("Questions can be up to 300 characters", {"text": "Questions can be up to 300 characters"})
    return text


@router.post("/{brief_id}/questions", status_code=201)
def add_question(brief_id: str, body: QuestionIn, request: Request, db: Session = Depends(get_db)):
    wid = ws_id(request)
    b = get_brief_or_404(db, wid, brief_id)
    text = _question_text(body.text)
    count = db.scalar(select(func.count()).select_from(Question).where(Question.workspace_id == wid, Question.brief_id == brief_id)) or 0
    if count >= MAX_QUESTIONS:
        bad("A brief can have up to 20 questions.")
    origin = body.origin if body.origin in ("ai", "edited", "added") else "added"
    reason = clean(body.reason)[:300] if body.origin else ""
    if isinstance(body.position, int) and 0 <= body.position < 100:
        position = body.position
        # Make room so an undone delete goes back to the same place.
        for q in db.scalars(select(Question).where(Question.workspace_id == wid, Question.brief_id == brief_id, Question.position >= position)):
            q.position += 1
    else:
        position = (db.scalar(select(func.max(Question.position)).where(Question.workspace_id == wid, Question.brief_id == brief_id)) or 0) + 1
    db.add(Question(workspace_id=wid, brief_id=brief_id, text=text, reason=reason, origin=origin, position=position))
    db.commit()
    return brief_detail(db, b)


def _get_question(db: Session, wid: str, brief_id: str, qid: int) -> Question:
    q = db.scalar(select(Question).where(Question.workspace_id == wid, Question.brief_id == brief_id, Question.id == qid))
    if not q:
        raise HTTPException(status_code=404, detail="That question was already deleted.")
    return q


@router.patch("/{brief_id}/questions/{qid}")
def edit_question(brief_id: str, qid: int, body: QuestionIn, request: Request, db: Session = Depends(get_db)):
    wid = ws_id(request)
    b = get_brief_or_404(db, wid, brief_id)
    q = _get_question(db, wid, brief_id, qid)
    text = _question_text(body.text)
    if text != q.text:
        q.text = text
        if q.origin == "ai":
            q.origin = "edited"
    db.commit()
    return brief_detail(db, b)


@router.delete("/{brief_id}/questions/{qid}")
def delete_question(brief_id: str, qid: int, request: Request, db: Session = Depends(get_db)):
    wid = ws_id(request)
    b = get_brief_or_404(db, wid, brief_id)
    q = _get_question(db, wid, brief_id, qid)
    db.delete(q)
    db.commit()
    return brief_detail(db, b)
