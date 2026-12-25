"""Application configuration loaded from environment variables."""

from dataclasses import dataclass
from functools import lru_cache
import os
from urllib.parse import quote_plus

from dotenv import load_dotenv

load_dotenv()


def _parse_bool(value: str | None, default: bool) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _parse_csv(value: str | None, default: tuple[str, ...]) -> tuple[str, ...]:
    if not value:
        return default
    items = tuple(item.strip() for item in value.split(",") if item.strip())
    return items or default


@dataclass(frozen=True)
class Settings:
    """Runtime settings for the ANTOJ backend API."""

    app_name: str
    app_env: str
    database_url: str | None
    db_server: str
    db_port: int
    db_name: str
    db_user: str
    db_password: str
    db_driver: str
    db_trust_server_certificate: bool
    redis_url: str | None
    redis_host: str
    redis_port: int
    redis_db: int
    redis_password: str | None
    judge_queue_key: str
    jwt_secret_key: str
    jwt_algorithm: str
    jwt_access_token_expire_minutes: int
    cors_origins: tuple[str, ...]
    auth_dev_fallback_enabled: bool
    auth_dev_default_user_id: int
    max_source_code_bytes: int
    google_client_id: str | None = None
    google_client_secret: str | None = None
    google_redirect_uri: str | None = None
    frontend_url: str = "http://localhost:5173"
    password_reset_expire_minutes: int = 15
    email_provider: str = "log"
    email_from: str = "ANTOJ <no-reply@antoj.local>"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = True
    resend_api_key: str | None = None

    @property
    def sqlalchemy_database_uri(self) -> str:
        """Build the SQLAlchemy connection URI for SQL Server (or return DATABASE_URL override)."""
        if self.database_url:
            return self.database_url

        odbc_params = (
            f"DRIVER={{{self.db_driver}}};"
            f"SERVER={self.db_server},{self.db_port};"
            f"DATABASE={self.db_name};"
            f"UID={self.db_user};"
            f"PWD={self.db_password};"
            f"TrustServerCertificate={'yes' if self.db_trust_server_certificate else 'no'};"
        )
        return f"mssql+pyodbc:///?odbc_connect={quote_plus(odbc_params)}"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings."""
    app_env = os.getenv("APP_ENV", "development").strip().lower()
    fallback_default = app_env != "production"

    return Settings(
        app_name=os.getenv("APP_NAME", "ANTOJ Backend API"),
        app_env=app_env,
        database_url=os.getenv("DATABASE_URL"),
        db_server=os.getenv("DB_SERVER", "localhost"),
        db_port=int(os.getenv("DB_PORT", "1433")),
        db_name=os.getenv("DB_NAME", "ANTOJ"),
        db_user=os.getenv("DB_USER", "sa"),
        db_password=os.getenv("DB_PASSWORD", ""),
        db_driver=os.getenv("DB_DRIVER", "ODBC Driver 18 for SQL Server"),
        db_trust_server_certificate=_parse_bool(os.getenv("DB_TRUST_SERVER_CERTIFICATE"), True),
        redis_url=os.getenv("REDIS_URL"),
        redis_host=os.getenv("REDIS_HOST", "localhost"),
        redis_port=int(os.getenv("REDIS_PORT", "6379")),
        redis_db=int(os.getenv("REDIS_DB", "0")),
        redis_password=os.getenv("REDIS_PASSWORD") or None,
        judge_queue_key=os.getenv("JUDGE_QUEUE_KEY", "antoj:judge:queue"),
        jwt_secret_key=os.getenv("JWT_SECRET_KEY", "dev-insecure-secret-change-me"),
        jwt_algorithm=os.getenv("JWT_ALGORITHM", "HS256"),
        jwt_access_token_expire_minutes=int(os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "10080")),
        cors_origins=_parse_csv(
            os.getenv("CORS_ORIGINS"),
            ("http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"),
        ),
        auth_dev_fallback_enabled=_parse_bool(
            os.getenv("AUTH_DEV_FALLBACK_ENABLED"), fallback_default
        ),
        auth_dev_default_user_id=int(os.getenv("AUTH_DEV_DEFAULT_USER_ID", "1")),
        max_source_code_bytes=int(os.getenv("MAX_SOURCE_CODE_BYTES", "65536")),
        google_client_id=(os.getenv("GOOGLE_CLIENT_ID") or "").strip() or None,
        google_client_secret=(os.getenv("GOOGLE_CLIENT_SECRET") or "").strip() or None,
        google_redirect_uri=(os.getenv("GOOGLE_REDIRECT_URI") or "").strip() or None,
        frontend_url=(os.getenv("FRONTEND_URL") or "http://localhost:5173").strip().rstrip("/"),
        password_reset_expire_minutes=int(os.getenv("PASSWORD_RESET_EXPIRE_MINUTES", "15")),
        email_provider=(os.getenv("EMAIL_PROVIDER") or "log").strip().lower(),
        email_from=(os.getenv("EMAIL_FROM") or "ANTOJ <no-reply@antoj.local>").strip(),
        smtp_host=(os.getenv("SMTP_HOST") or "").strip(),
        smtp_port=int(os.getenv("SMTP_PORT", "587")),
        smtp_user=(os.getenv("SMTP_USER") or "").strip(),
        smtp_password=os.getenv("SMTP_PASSWORD") or "",
        smtp_use_tls=_parse_bool(os.getenv("SMTP_USE_TLS"), True),
        resend_api_key=(os.getenv("RESEND_API_KEY") or "").strip() or None,
    )