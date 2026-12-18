"""Usage limits for real AI runs (Fahad, 2026-12-19). Server side, stored in usage_events.

- 10 runs per workspace per UTC day
- 20 runs per IP per rolling hour (IP = first X-Forwarded-For entry)
- 100 runs per server per UTC day
A run counts only when at least one model call was made. Reset and clearing cookies never
give runs back: usage_events is never touched by Reset.
"""

from datetime import datetime, timedelta, timezone

from fastapi import Request
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from models import UsageEvent

WORKSPACE_PER_DAY = 10
IP_PER_HOUR = 20
SERVER_PER_DAY = 100

MSG_WORKSPACE = "You've used today's 10 AI runs for this workspace. They reset at 00:00 UTC."
MSG_SERVER = "The demo has reached today's AI limit for everyone. It resets at 00:00 UTC."


def msg_ip(until: datetime) -> str:
    return f"Too many AI runs from your network in the last hour. Try again after {until.strftime('%H:%M')} UTC."


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    first = fwd.split(",")[0].strip()
    if first:
        return first[:64]
    return (request.client.host if request.client else "unknown")[:64]


def _day_start(now: datetime) -> datetime:
    return now.replace(hour=0, minute=0, second=0, microsecond=0)


def workspace_runs_today(db: Session, workspace_id: str) -> int:
    now = datetime.now(timezone.utc)
    return db.scalar(
        select(func.count()).select_from(UsageEvent).where(
            UsageEvent.workspace_id == workspace_id, UsageEvent.created_at >= _day_start(now)
        )
    ) or 0


def runs_left(db: Session, workspace_id: str) -> int:
    return max(0, WORKSPACE_PER_DAY - workspace_runs_today(db, workspace_id))


def check_limits(db: Session, workspace_id: str, ip: str) -> str | None:
    """Return the refusal message, or None when a run is allowed."""
    now = datetime.now(timezone.utc)
    if workspace_runs_today(db, workspace_id) >= WORKSPACE_PER_DAY:
        return MSG_WORKSPACE
    hour_ago = now - timedelta(hours=1)
    ip_rows = db.scalars(
        select(UsageEvent.created_at)
        .where(UsageEvent.ip == ip, UsageEvent.created_at > hour_ago)
        .order_by(UsageEvent.created_at)
    ).all()
    if len(ip_rows) >= IP_PER_HOUR:
        # The oldest run in the window drops out one hour after it started.
        oldest = ip_rows[len(ip_rows) - IP_PER_HOUR]
        return msg_ip(oldest + timedelta(hours=1, minutes=1))
    server_today = db.scalar(
        select(func.count()).select_from(UsageEvent).where(UsageEvent.created_at >= _day_start(now))
    ) or 0
    if server_today >= SERVER_PER_DAY:
        return MSG_SERVER
    return None


def record_run(db: Session, workspace_id: str, ip: str) -> None:
    db.add(UsageEvent(workspace_id=workspace_id, ip=ip))
    db.commit()


def prune(db: Session) -> None:
    db.execute(delete(UsageEvent).where(UsageEvent.created_at < datetime.now(timezone.utc) - timedelta(days=2)))
