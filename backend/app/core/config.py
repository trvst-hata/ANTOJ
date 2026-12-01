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
    jwt_secret_key: str
    jwt_algorithm: str
    jwt_access_token_expire_minutes: int
    cors_origins: tuple[str, ...]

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
        jwt_secret_key=os.getenv("JWT_SECRET_KEY", "dev-insecure-secret-change-me"),
        jwt_algorithm=os.getenv("JWT_ALGORITHM", "HS256"),
        jwt_access_token_expire_minutes=int(os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "60")),
        cors_origins=_parse_csv(
            os.getenv("CORS_ORIGINS"),
            ("http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"),
        ),
    )
