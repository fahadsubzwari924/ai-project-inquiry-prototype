"""POST /api/briefs/{id}/run: one analysis of one brief.

Order: simulate slow/error -> lock (one run per brief) -> timeout flag -> limit flag ->
seeded/no key (stored sample for unchanged sample briefs, keyword mode otherwise) ->
real agent (limits checked first; counted once the first model call is made).
"""

import logging
import os
import time
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy import or_, update
from sqlalchemy.orm import Session

from agent import RunFailed, RunTimeout, run_agent
from common import apply_result, brief_detail, finalize_result, get_brief_or_404, today, ws_id
from db import get_db
from keyword_mode import run_keyword
from limits import MSG_WORKSPACE, check_limits, client_ip, record_run
from models import Brief, Run
from seed import finalize_sample
from simulate import apply_slow_error, sim_flag

router = APIRouter(prefix="/api/briefs")
log = logging.getLogger("briefdesk.runs")

MSG_TIMEOUT = "The AI service didn't answer in time. Your edits are saved."
MSG_FAILED = "The analysis couldn't run. Your edits are saved."
MSG_BUSY = "This brief is already being analysed."


def _lock(db: Session, wid: str, brief_id: str) -> bool:
    now = datetime.now(timezone.utc)
    res = db.execute(
        update(Brief)
        .where(
            Brief.workspace_id == wid,
            Brief.id == brief_id,
            or_(Brief.running_since.is_(None), Brief.running_since < now - timedelta(minutes=2)),
        )
        .values(running_since=now)
        .returning(Brief.id)
    ).first()
    db.commit()
    return res is not None


def _unlock(db: Session, wid: str, brief_id: str) -> None:
    db.rollback()
    db.execute(update(Brief).where(Brief.workspace_id == wid, Brief.id == brief_id).values(running_since=None))
    db.commit()


def _set_status(db: Session, b: Brief, status: str) -> None:
    b.run_status = status
    b.run_status_at = today()
    db.commit()


@router.post("/{brief_id}/run")
def run_brief(brief_id: str, request: Request, db: Session = Depends(get_db)):
    wid = ws_id(request)
    flag = sim_flag(request)
    # Logged for every run so the X-Forwarded-For pass-through (used by the IP limit) can be checked.
    log.info("run request brief=%s ip=%s flag=%s", brief_id, client_ip(request), flag or "none")
    if flag in ("slow", "error"):
        apply_slow_error(request, MSG_FAILED)
    b = get_brief_or_404(db, wid, brief_id)

    if flag == "limit":
        # Answers as if this workspace's daily limit is reached. Nothing changes; doesn't count.
        return JSONResponse({"message": MSG_WORKSPACE}, status_code=429)

    if not _lock(db, wid, brief_id):
        return JSONResponse({"message": MSG_BUSY}, status_code=409)

    run = Run(workspace_id=wid, brief_id=brief_id, mode="", status="running")
    db.add(run)
    db.commit()
    try:
        b = get_brief_or_404(db, wid, brief_id)

        if flag == "timeout":
            # Demo: the AI service doesn't answer. No model call, so it doesn't count.
            time.sleep(3)
            run.mode, run.status, run.finished_at, run.error = "timeout", "timed_out", datetime.now(timezone.utc), "simulated timeout"
            _set_status(db, b, "Timed out")
            return JSONResponse({"message": MSG_TIMEOUT}, status_code=504)

        has_key = bool(os.getenv("ANTHROPIC_API_KEY"))
        if flag == "seeded" or not has_key:
            if b.sample_analysis and b.sample_text == b.brief_text:
                from common import project_ids

                result = finalize_sample(b.sample_analysis, set(project_ids(db, wid)))
                result["finished_on"] = today()
            else:
                result = finalize_result(db, wid, run_keyword(db, wid, b.title, b.brief_text, b.budget))
        else:
            ip = client_ip(request)
            refusal = check_limits(db, wid, ip)
            if refusal:
                run.mode, run.status, run.finished_at, run.error = "ai", "refused", datetime.now(timezone.utc), "limit"
                db.commit()
                return JSONResponse({"message": refusal}, status_code=429)
            log.info("real run brief=%s ip=%s", brief_id, ip)

            def count_it() -> None:
                record_run(db, wid, ip)
                run.counted = True

            run.mode = "ai"
            try:
                raw = run_agent(db, wid, b.id, b.title, b.brief_text, count_it)
            except RunTimeout:
                run.status, run.finished_at, run.error = "timed_out", datetime.now(timezone.utc), "timeout"
                _set_status(db, b, "Timed out")
                return JSONResponse({"message": MSG_TIMEOUT}, status_code=504)
            except RunFailed as exc:
                run.status, run.finished_at, run.error = "failed", datetime.now(timezone.utc), str(exc)[:500]
                _set_status(db, b, "Failed")
                log.warning("run failed brief=%s: %s", brief_id, exc)
                return JSONResponse({"message": MSG_FAILED}, status_code=502)
            result = finalize_result(db, wid, raw)

        run.mode = run.mode or result["mode"]
        run.status, run.finished_at = "done", datetime.now(timezone.utc)
        run.model_calls = result.get("model_calls", 0)
        run.tool_calls = result.get("tool_calls", [])
        run.result = {k: v for k, v in result.items() if k != "tool_calls"}
        apply_result(db, b, result)
        db.commit()
        return brief_detail(db, b)
    except Exception:
        log.exception("run crashed brief=%s", brief_id)
        db.rollback()
        b2 = db.get(Brief, (wid, brief_id))
        if b2:
            _set_status(db, b2, "Failed")
        return JSONResponse({"message": MSG_FAILED}, status_code=500)
    finally:
        _unlock(db, wid, brief_id)
