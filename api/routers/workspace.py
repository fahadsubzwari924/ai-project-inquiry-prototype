"""Workspace: import token, counts, runs left, and the permanent Reset."""

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from common import MAX_BRIEFS, MAX_PROJECTS, count_briefs, count_projects, ws_id
from db import get_db
from limits import IP_PER_HOUR, SERVER_PER_DAY, WORKSPACE_PER_DAY, runs_left
from routers.imports import MAX_BYTES, MAX_ROWS
from models import Workspace
from seed import clear_workspace, seed_workspace

router = APIRouter(prefix="/api/workspace")


def _info(db: Session, wid: str) -> dict:
    ws = db.get(Workspace, wid)
    return {
        "import_token": ws.import_token if ws else "",
        "brief_count": count_briefs(db, wid),
        "project_count": count_projects(db, wid),
        "runs_left": runs_left(db, wid),
        "runs_limit": WORKSPACE_PER_DAY,
        # One source for the "Demo limits" panel in the web.
        "limits": {
            "runs_per_workspace_per_day": WORKSPACE_PER_DAY,
            "runs_per_ip_per_hour": IP_PER_HOUR,
            "runs_per_server_per_day": SERVER_PER_DAY,
            "brief_max_chars": 6000,
            "question_max_chars": 300,
            "import_max_briefs": MAX_ROWS,
            "import_max_kb": MAX_BYTES // 1024,
            "max_briefs": MAX_BRIEFS,
            "max_projects": MAX_PROJECTS,
            "idle_days_before_delete": 7,
        },
    }


@router.get("")
def get_workspace(request: Request, db: Session = Depends(get_db)):
    return _info(db, ws_id(request))


@router.post("/reset")
def reset_workspace(request: Request, db: Session = Depends(get_db)):
    """Deletes every row of this workspace in one transaction and re-copies seed v1.
    Keeps the workspace ID and import token. Usage counts are not given back."""
    wid = ws_id(request)
    try:
        clear_workspace(db, wid)
        db.flush()
        seed_workspace(db, wid)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return _info(db, wid)
