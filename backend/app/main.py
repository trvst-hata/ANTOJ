"""FastAPI application entrypoint for the ANTOJ backend."""

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from redis import Redis
from redis.exceptions import RedisError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.routes.admin import router as admin_router
from app.api.routes.auth import router as auth_router
from app.api.routes.comments import router as comments_router
from app.api.routes.community import router as community_router
from app.api.routes.contests import router as contests_router
from app.api.routes.learning import router as learning_router
from app.api.routes.organizations import router as organizations_router
from app.api.routes.problems import router as problems_router
from app.api.routes.plagiarism import router as plagiarism_router
from app.api.routes.ratings import router as ratings_router
from app.api.routes.submissions import get_redis, router as submissions_router
from app.api.routes.system import router as system_router
from app.api.routes.tags import router as tags_router
from app.core.config import get_settings
from app.db.session import get_db


def create_app() -> FastAPI:
    """Build and configure the FastAPI application instance."""
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        description="ANTOJ Online Judge Backend API",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(SQLAlchemyError)
    def sqlalchemy_exception_handler(_request: Request, _exc: SQLAlchemyError) -> JSONResponse:
        return JSONResponse(
            status_code=503,
            content={"detail": "Dịch vụ cơ sở dữ liệu tạm thời không khả dụng."},
        )

    @app.get("/health", tags=["health"])
    def health_check(
        db: Session = Depends(get_db),
        redis_client: Redis = Depends(get_redis),
    ) -> dict[str, str]:
        db_status = "ok"
        redis_status = "ok"
        try:
            db.execute(text("SELECT 1"))
        except SQLAlchemyError:
            db_status = "error"

        try:
            if not redis_client.ping():
                redis_status = "error"
        except RedisError:
            redis_status = "error"

        overall = "ok" if db_status == "ok" and redis_status == "ok" else "degraded"
        return {"status": overall, "database": db_status, "redis": redis_status}

    app.include_router(auth_router)
    app.include_router(problems_router)
    app.include_router(comments_router)
    app.include_router(community_router)
    app.include_router(tags_router)
    app.include_router(contests_router)
    app.include_router(organizations_router)
    app.include_router(learning_router)
    app.include_router(submissions_router)
    app.include_router(system_router)
    app.include_router(admin_router)
    app.include_router(plagiarism_router)
    app.include_router(ratings_router)
    return app


app = create_app()