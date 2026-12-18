"""Import briefs from CSV (paste or file) and from the REST API, matched by ID.

Rules (build-spec §4): rows match by `id` within the workspace. Same id and same text (trimmed,
whitespace collapsed) -> unchanged. Same id, new text -> updated (text, title, client, budget
replaced; run status "Brief changed"; reviewer questions, decision and old matches kept).
New id -> new inquiry. Row without id -> skipped and listed. One import = one transaction.
"""

import csv
import io
import json
import re
from datetime import date

from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from fastapi.responses import PlainTextResponse
from starlette.concurrency import run_in_threadpool
from sqlalchemy import select

from common import MAX_BRIEFS, count_briefs, today
from db import SessionLocal
from models import Brief, BriefImport, Workspace
from seed import SAMPLE_CSV, UPDATED_2041_CSV
from simulate import apply_slow_error

router = APIRouter(prefix="/api/import")

MAX_BYTES = 200 * 1024
MAX_ROWS = 20
MSG_ERROR = "Couldn't import. Nothing was changed. Please try again."
MSG_TOO_BIG = "Files can be up to 200 KB."
MSG_TOO_MANY = "Import up to 20 briefs at a time."
MSG_FULL = "This workspace holds up to 50 briefs. Delete some or reset the demo."
MSG_TOKEN = "Unknown import token. Copy yours from the Import page."
COLUMNS = ["id", "received_at", "client", "title", "budget", "brief"]
WS = re.compile(r"\s+")


def _norm(text: str) -> str:
    return WS.sub(" ", text).strip()


def _bad(message: str, status: int = 400):
    raise HTTPException(status_code=status, detail=message)


def parse_csv(text: str) -> list[dict]:
    text = text.lstrip("\ufeff")
    if not text.strip():
        _bad("Paste CSV text or choose a file first.")
    reader = csv.DictReader(io.StringIO(text))
    header = [h.strip().lower() for h in (reader.fieldnames or [])]
    if "id" not in header or "brief" not in header:
        _bad("The CSV needs a header row: id,received_at,client,title,budget,brief")
    reader.fieldnames = header
    rows = []
    for r in reader:
        if not any((v or "").strip() for k, v in r.items() if k):
            continue
        rows.append({k: (r.get(k) or "") for k in COLUMNS})
    return rows


def _valid_date(value: str) -> str:
    try:
        return date.fromisoformat(value.strip()).isoformat()
    except ValueError:
        return today()


def import_rows(wid: str, rows: list[dict], source: str) -> dict:
    if len(rows) > MAX_ROWS:
        _bad(MSG_TOO_MANY)
    if not rows:
        _bad("There are no rows to import.")
    db = SessionLocal()
    try:
        existing = {b.id: b for b in db.scalars(select(Brief).where(Brief.workspace_id == wid)).all()}
        new_ids = {str(r.get("id") or "").strip() for r in rows} - set(existing) - {""}
        if count_briefs(db, wid) + len(new_ids) > MAX_BRIEFS:
            _bad(MSG_FULL)
        created = updated = unchanged = 0
        skipped: list[str] = []
        results = []
        on = today()
        for n, r in enumerate(rows, start=1):
            rid = str(r.get("id") or "").strip()
            text = str(r.get("brief") or "").strip()
            title = str(r.get("title") or "").strip() or "Untitled brief"
            client = str(r.get("client") or "").strip()[:120]
            budget = str(r.get("budget") or "").strip()[:60]
            if not rid:
                skipped.append(f"Row {n} skipped: missing id")
                continue
            if len(rid) > 40:
                skipped.append(f"Row {n} skipped: id is over 40 characters")
                continue
            if not text:
                skipped.append(f"Row {n} skipped: missing brief text")
                continue
            if len(text) > 6000:
                skipped.append(f"Row {n} skipped: brief is over 6,000 characters")
                continue
            if len(title) > 200:
                skipped.append(f"Row {n} skipped: title is over 200 characters")
                continue
            b = existing.get(rid)
            if b is None:
                b = Brief(
                    workspace_id=wid,
                    id=rid,
                    received_at=_valid_date(str(r.get("received_at") or "")),
                    source=source,
                    client_type=client,
                    title=title,
                    budget=budget,
                    brief_text=text,
                    run_status="Not analysed",
                    decision="Open",
                )
                db.add(b)
                db.flush()
                existing[rid] = b
                outcome = "new"
                created += 1
            elif _norm(b.brief_text) == _norm(text):
                outcome = "unchanged"
                unchanged += 1
            else:
                b.brief_text, b.title, b.client_type, b.budget = text, title, client, budget
                if b.analysis:
                    b.run_status = "Brief changed"
                    b.run_status_at = on
                outcome = "updated"
                updated += 1
            db.add(BriefImport(workspace_id=wid, brief_id=rid, source=source, imported_on=on, outcome=outcome))
            results.append({"id": rid, "outcome": outcome})
        db.commit()
        return {"created": created, "updated": updated, "unchanged": unchanged, "skipped": skipped, "rows": results}
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def _token_workspace(token: str) -> str | None:
    db = SessionLocal()
    try:
        ws = db.scalar(select(Workspace).where(Workspace.import_token == token.strip()))
        return ws.id if ws else None
    finally:
        db.close()


@router.post("")
async def import_json(request: Request):
    """JSON body: {"briefs": [{id, received_at, client, title, budget, brief}]} (REST API)
    or {"format": "csv", "text": "..."} (the paste box). Auth: X-Import-Token header or the workspace cookie."""
    await run_in_threadpool(apply_slow_error, request, MSG_ERROR)
    token = request.headers.get("x-import-token")
    if token is not None:
        wid = await run_in_threadpool(_token_workspace, token)
        if not wid:
            return _json({"message": MSG_TOKEN}, 401)
    else:
        wid = getattr(request.state, "ws_id", None)
        if not wid:
            return _json({"message": "Send your import token in the X-Import-Token header."}, 401)
    raw = await request.body()
    if len(raw) > MAX_BYTES:
        return _json({"message": MSG_TOO_BIG}, 413)
    try:
        body = json.loads(raw or b"{}")
    except (json.JSONDecodeError, UnicodeDecodeError):
        return _json({"message": "The request body isn't valid JSON."}, 400)
    if not isinstance(body, dict):
        return _json({"message": "Send a JSON object with a \"briefs\" list."}, 400)
    if body.get("format") == "csv":
        if not isinstance(body.get("text"), str):
            return _json({"message": "Paste CSV text or choose a file first."}, 400)
        rows = parse_csv(body["text"])
        source = "CSV"
    else:
        briefs = body.get("briefs")
        if not isinstance(briefs, list) or not all(isinstance(x, dict) for x in briefs):
            return _json({"message": "Send a JSON object with a \"briefs\" list."}, 400)
        rows = [{k: ("" if x.get(k) is None else str(x.get(k))) for k in COLUMNS} for x in briefs]
        source = "REST API"
    return await run_in_threadpool(import_rows, wid, rows, source)


@router.post("/file")
async def import_file(request: Request, file: UploadFile = File(...)):
    await run_in_threadpool(apply_slow_error, request, MSG_ERROR)
    wid = getattr(request.state, "ws_id", None)
    if not wid:
        return _json({"message": "No workspace. Reload the page."}, 401)
    if not (file.filename or "").lower().endswith(".csv"):
        return _json({"message": "Choose a .csv file."}, 400)
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        return _json({"message": MSG_TOO_BIG}, 413)
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        return _json({"message": "Save the CSV as UTF-8 and try again."}, 400)
    rows = parse_csv(text)
    return await run_in_threadpool(import_rows, wid, rows, "CSV")


@router.get("/sample")
def sample_csv(variant: str = "sample", download: int = 0):
    body = UPDATED_2041_CSV if variant == "updated" else SAMPLE_CSV
    headers = {"Content-Disposition": 'attachment; filename="sample-briefs.csv"'} if download else {}
    return PlainTextResponse(body, media_type="text/csv; charset=utf-8", headers=headers)


def _json(payload: dict, status: int):
    from fastapi.responses import JSONResponse

    return JSONResponse(payload, status_code=status)
