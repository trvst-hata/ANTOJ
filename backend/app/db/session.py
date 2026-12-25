"""SQLAlchemy engine and per-request database session dependency."""

from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings


def create_db_engine() -> Engine:
    """Create a SQLAlchemy engine from current runtime settings."""
    settings = get_settings()
    uri = settings.sqlalchemy_database_uri
    connect_args: dict[str, object] = {}
    if uri.startswith("sqlite"):
        connect_args["check_same_thread"] = False
    return create_engine(uri, pool_pre_ping=True, future=True, connect_args=connect_args)


engine = create_db_engine()
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False, expire_on_commit=False)


def get_session_factory() -> sessionmaker[Session]:
    """Return the configured SQLAlchemy sessionmaker for short-lived sessions."""
    return SessionLocal


def get_db() -> Generator[Session, None, None]:
    """Yield a SQLAlchemy session and guarantee cleanup after the request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
