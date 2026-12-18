"""Project library: list, add, read, edit, delete. The next run uses whatever is here."""

from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from agent import project_dict
from common import MAX_PROJECTS, clean, count_projects, next_number_id, ws_id
from db import get_db
from models import Project
from schemas import ProjectIn
from simulate import apply_slow_error

router = APIRouter(prefix="/api/projects")


def _tags(value: object, label: str, errors: dict, key: str) -> list[str]:
    if isinstance(value, list):
        parts = [str(v) for v in value]
    elif isinstance(value, str):
        parts = value.split(",")
    else:
        parts = []
    tags = []
    for p in parts:
        t = p.strip()
        if t and t not in tags:
            tags.append(t)
    if len(tags) > 20 or any(len(t) > 40 for t in tags):
        errors[key] = f"Up to 20 {label}, each up to 40 characters."
    return tags


def _validate(body: ProjectIn) -> dict:
    errors: dict[str, str] = {}
    title, client_type, summary, lesson = clean(body.title), clean(body.client_type), clean(body.summary), clean(body.lesson)
    finished = clean(body.finished_on)
    if not title:
        errors["title"] = "Title is required"
    elif len(title) > 200:
        errors["title"] = "Titles can be up to 200 characters."
    if len(client_type) > 120:
        errors["client_type"] = "Client type can be up to 120 characters."
    if finished:
        try:
            d = date.fromisoformat(finished)
            if len(finished) != 10:
                raise ValueError
            if d > datetime.now(timezone.utc).date():
                errors["finished_on"] = "Finished on can't be in the future."
        except ValueError:
            errors["finished_on"] = "Use the format YYYY-MM-DD, for example 2025-06-30."
    if not summary:
        errors["summary"] = "Summary is required"
    elif len(summary) > 2000:
        errors["summary"] = "Summaries can be up to 2,000 characters."
    if len(lesson) > 300:
        errors["lesson"] = "Lessons can be up to 300 characters."
    caps = _tags(body.capabilities, "capabilities", errors, "capabilities")
    ints = _tags(body.integrations, "integrations", errors, "integrations")
    if errors:
        raise HTTPException(status_code=400, detail={"message": next(iter(errors.values())), "errors": errors})
    return {
        "title": title,
        "client_type": client_type,
        "finished_on": finished or None,
        "summary": summary,
        "capabilities": caps,
        "integrations": ints,
        "lesson": lesson,
    }


def _get(db: Session, wid: str, project_id: str) -> Project:
    p = db.scalar(select(Project).where(Project.workspace_id == wid, Project.id == project_id))
    if not p:
        raise HTTPException(status_code=404, detail="We couldn't find that project in this workspace's library.")
    return p


@router.get("")
def list_projects(request: Request, db: Session = Depends(get_db)):
    apply_slow_error(request, "Couldn't load the project library. Please try again.")
    wid = ws_id(request)
    rows = db.scalars(select(Project).where(Project.workspace_id == wid).order_by(Project.id)).all()
    return {"projects": [project_dict(p) for p in rows], "limit": MAX_PROJECTS}


@router.post("", status_code=201)
def add_project(body: ProjectIn, request: Request, db: Session = Depends(get_db)):
    wid = ws_id(request)
    data = _validate(body)
    if count_projects(db, wid) >= MAX_PROJECTS:
        raise HTTPException(status_code=400, detail="The library holds up to 50 projects in this demo. Delete some or reset the demo.")
    ids = list(db.scalars(select(Project.id).where(Project.workspace_id == wid)).all())
    new_id = next_number_id(ids, "PRJ-", 0, width=3)
    p = Project(workspace_id=wid, id=new_id, **data)
    db.add(p)
    db.commit()
    return project_dict(p)


@router.get("/{project_id}")
def get_project(project_id: str, request: Request, db: Session = Depends(get_db)):
    apply_slow_error(request, "Couldn't load this project. Please try again.")
    return project_dict(_get(db, ws_id(request), project_id))


@router.put("/{project_id}")
def edit_project(project_id: str, body: ProjectIn, request: Request, db: Session = Depends(get_db)):
    p = _get(db, ws_id(request), project_id)
    for k, v in _validate(body).items():
        setattr(p, k, v)
    db.commit()
    return project_dict(p)


@router.delete("/{project_id}")
def delete_project(project_id: str, request: Request, db: Session = Depends(get_db)):
    p = _get(db, ws_id(request), project_id)
    db.delete(p)
    db.commit()
    return {"deleted": project_id}
