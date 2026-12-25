"""Public system status, judge worker heartbeat, queue depth, and compiler catalog (ANTOJ-112)."""

from datetime import datetime, timedelta, timezone
import json
import os

from fastapi import APIRouter, Depends, status
from redis import Redis
from redis.exceptions import RedisError
from sqlalchemy import func, select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.routes.submissions import get_redis
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.submission import Submission
from app.schemas.system import CompilerInfo, SystemStatusResponse

router = APIRouter(prefix="/api/system", tags=["system"])

WORKER_HEARTBEAT_KEY = "antoj:worker:heartbeat"

SUPPORTED_COMPILERS: list[CompilerInfo] = [
    CompilerInfo(id="c", label="C (GCC 12)", compiler="gcc -O2 -std=c11", file_extension=".c"),
    CompilerInfo(id="cpp", label="C++ (G++ 12)", compiler="g++ -O2 -std=c++17", file_extension=".cpp"),
    CompilerInfo(id="python", label="Python 3", compiler="python3", file_extension=".py"),
    CompilerInfo(id="java", label="Java (OpenJDK)", compiler="javac / java", file_extension=".java"),
    CompilerInfo(id="javascript", label="JavaScript (Node.js)", compiler="node", file_extension=".js"),
]


@router.get(
    "/status",
    response_model=SystemStatusResponse,
    status_code=status.HTTP_200_OK,
    summary="Get public judge system status, worker heartbeat, queue length, and supported languages",
)
def read_system_status(
    db: Session = Depends(get_db),
    redis_client: Redis = Depends(get_redis),
    settings: Settings = Depends(get_settings),
) -> SystemStatusResponse:
    db_status = "ok"
    submissions_24h = 0
    try:
        db.execute(text("SELECT 1"))
        since = (datetime.now(timezone.utc) - timedelta(hours=24)).replace(tzinfo=None)
        submissions_24h = int(
            db.scalar(
                select(func.count())
                .select_from(Submission)
                .where(Submission.created_at >= since)
            )
            or 0
        )
    except SQLAlchemyError:
        db_status = "error"

    redis_status = "ok"
    queue_length = 0
    worker_online = False
    worker_last_seen: str | None = None
    worker_hostname: str | None = None
    sandbox_image = os.getenv("SANDBOX_IMAGE", "antoj-judge-sandbox:latest")

    try:
        if not redis_client.ping():
            redis_status = "error"
        else:
            queue_length = int(redis_client.llen(settings.judge_queue_key) or 0)
            raw_hb = redis_client.get(WORKER_HEARTBEAT_KEY)
            if raw_hb:
                hb_text = raw_hb.decode("utf-8") if isinstance(raw_hb, (bytes, bytearray)) else str(raw_hb)
                hb_data = json.loads(hb_text)
                if isinstance(hb_data, dict):
                    worker_online = True
                    worker_last_seen = str(hb_data.get("updated_at")) if hb_data.get("updated_at") else None
                    worker_hostname = str(hb_data.get("hostname")) if hb_data.get("hostname") else None
                    if hb_data.get("sandbox_image"):
                        sandbox_image = str(hb_data["sandbox_image"])
    except (RedisError, json.JSONDecodeError, ValueError, TypeError):
        if redis_status == "ok":
            # Heartbeat parse issue shouldn't mark Redis itself down
            pass
        else:
            redis_status = "error"

    overall = "ok" if db_status == "ok" and redis_status == "ok" else "degraded"
    return SystemStatusResponse(
        status=overall,
        database=db_status,
        redis=redis_status,
        worker_online=worker_online,
        worker_last_seen=worker_last_seen,
        worker_hostname=worker_hostname,
        sandbox_image=sandbox_image,
        queue_length=queue_length,
        submissions_24h=submissions_24h,
        supported_languages=SUPPORTED_COMPILERS,
    )
