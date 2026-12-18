"""Health checks, and the existence check the web uses to answer HTTP 404 for unknown IDs."""

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from sqlalchemy import select

from db import SessionLocal
from models import Brief, Project
from seed import BRIEFS, PROJECTS
from common import workspace_exists

router = APIRouter()


@router.get("/health")
@router.get("/api/health")
def health():
    return {"status": "ok"}


@router.get("/api/exists/{kind}/{item_id}")
def exists(kind: str, item_id: str, request: Request):
    """200 when the item exists in the caller's workspace (or, with no workspace yet, in seed v1);
    404 otherwise. Never creates a workspace."""
    if kind not in ("briefs", "projects"):
        return JSONResponse({"message": "Unknown kind."}, status_code=404)
    cookie = request.cookies.get("bd_ws")
    db = SessionLocal()
    try:
        if not workspace_exists(db, cookie):
            seed_ids = {b["id"] for b in BRIEFS} if kind == "briefs" else {p["id"] for p in PROJECTS}
            found = item_id in seed_ids
        elif kind == "briefs":
            found = db.scalar(select(Brief.id).where(Brief.workspace_id == cookie, Brief.id == item_id)) is not None
        else:
            found = db.scalar(select(Project.id).where(Project.workspace_id == cookie, Project.id == item_id)) is not None
    finally:
        db.close()
    return JSONResponse({"exists": found}, status_code=200 if found else 404)
