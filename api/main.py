"""BriefDesk API (FastAPI + PostgreSQL).

Every /api/* request belongs to a private workspace named by the `bd_ws` cookie. A request without
a valid cookie gets a new workspace with seed v1 copied in. The web calls this API through its own
origin (/api/* rewrite), so the cookie is first-party.
"""

import asyncio
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException as StarletteHTTPException

from common import delete_stale_workspaces, resolve_workspace
from db import Base, SessionLocal, engine, session_scope
from limits import prune
from routers import briefs, health, imports, projects, runs, workspace

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("briefdesk")

ON_RAILWAY = bool(os.getenv("RAILWAY_ENVIRONMENT_NAME") or os.getenv("RAILWAY_ENVIRONMENT"))
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "1" if ON_RAILWAY else "0") == "1"
COOKIE_MAX_AGE = 30 * 24 * 3600
NO_WORKSPACE_PATHS = ("/api/health", "/api/exists/", "/api/import/sample", "/api/sample-source/")


def cleanup() -> None:
    with session_scope() as db:
        removed = delete_stale_workspaces(db)
        prune(db)
    if removed:
        log.info("deleted %s workspaces unused for 7 days", removed)


async def hourly_cleanup() -> None:
    while True:
        await asyncio.sleep(3600)
        try:
            await run_in_threadpool(cleanup)
        except Exception:
            log.exception("cleanup failed")


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)
    await run_in_threadpool(cleanup)
    tasks = [asyncio.create_task(hourly_cleanup())]
    yield
    for t in tasks:
        t.cancel()


app = FastAPI(title="BriefDesk API", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None)


def _resolve(cookie: str | None) -> tuple[str, bool]:
    db = SessionLocal()
    try:
        return resolve_workspace(db, cookie)
    finally:
        db.close()


@app.middleware("http")
async def workspace_middleware(request: Request, call_next):
    path = request.url.path
    needs_ws = path.startswith("/api/") and not path.startswith(NO_WORKSPACE_PATHS) and path not in ("/api/docs", "/api/openapi.json")
    # A REST import with a token never creates a workspace (the token names one).
    if needs_ws and path == "/api/import" and request.headers.get("x-import-token") is not None:
        needs_ws = False
    if not needs_ws:
        return await call_next(request)
    try:
        wid, created = await run_in_threadpool(_resolve, request.cookies.get("bd_ws"))
    except Exception:
        log.exception("workspace lookup failed")
        return JSONResponse({"message": "The demo database isn't answering. Please try again in a moment."}, status_code=503)
    request.state.ws_id = wid
    response = await call_next(request)
    if created:
        response.set_cookie(
            "bd_ws", wid, max_age=COOKIE_MAX_AGE, path="/", samesite="lax", secure=COOKIE_SECURE, httponly=False
        )
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(StarletteHTTPException)
async def http_error(request: Request, exc: StarletteHTTPException):
    if isinstance(exc.detail, dict):
        body = {"message": exc.detail.get("message", "Something went wrong."), "errors": exc.detail.get("errors", {})}
    else:
        body = {"message": str(exc.detail) if exc.detail else "Something went wrong."}
    if exc.status_code == 404 and body["message"] == "Not Found":
        body["message"] = "There's nothing at this address."
    return JSONResponse(body, status_code=exc.status_code)


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    return JSONResponse({"message": "The request body isn't valid. Send a JSON object."}, status_code=400)


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    log.exception("unhandled error on %s", request.url.path)
    return JSONResponse({"message": "Something went wrong on our side. Please try again."}, status_code=500)


for r in (health.router, briefs.router, runs.router, imports.router, imports.source_router, projects.router, workspace.router):
    app.include_router(r)
