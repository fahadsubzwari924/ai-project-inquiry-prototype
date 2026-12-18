"""Demo flags: ?simulate=slow|error|seeded|timeout|limit (query string or `simulate` cookie)."""

import time

from fastapi import HTTPException, Request

FLAGS = {"slow", "error", "seeded", "timeout", "limit"}


def sim_flag(request: Request) -> str | None:
    value = request.query_params.get("simulate") or request.cookies.get("simulate")
    return value if value in FLAGS else None


def apply_slow_error(request: Request, error_message: str) -> None:
    """slow: wait 4 s. error: answer 500 with a readable message."""
    flag = sim_flag(request)
    if flag == "slow":
        time.sleep(4)
    elif flag == "error":
        raise HTTPException(status_code=500, detail=error_message)


def force_seeded(request: Request) -> bool:
    return sim_flag(request) == "seeded"
