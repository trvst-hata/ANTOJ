"""Configuration settings for the ANTOJ judge worker."""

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


@dataclass(frozen=True)
class WorkerSettings:
    """Runtime settings for Redis queue polling, SQL Server persistence, and Docker sandbox."""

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
    redis_blpop_timeout_s: int
    sandbox_image: str
    sandbox_cpus: str
    sandbox_pids_limit: int
    sandbox_user: str
    compile_timeout_s: int
    compile_memory_mb: int
    container_grace_timeout_s: int
    max_output_bytes: int
    testdata_dir: str | None

    @property
    def sqlalchemy_database_uri(self) -> str:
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
def get_worker_settings() -> WorkerSettings:
    """Return cached worker settings loaded from environment variables."""
    return WorkerSettings(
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
        redis_blpop_timeout_s=int(os.getenv("REDIS_BLPOP_TIMEOUT_S", "5")),
        sandbox_image=os.getenv("SANDBOX_IMAGE", "antoj-judge-sandbox:latest"),
        sandbox_cpus=os.getenv("SANDBOX_CPUS", "1.0"),
        sandbox_pids_limit=int(os.getenv("SANDBOX_PIDS_LIMIT", "64")),
        sandbox_user=os.getenv("SANDBOX_USER", "10001:10001"),
        compile_timeout_s=int(os.getenv("COMPILE_TIMEOUT_S", "15")),
        compile_memory_mb=int(os.getenv("COMPILE_MEMORY_MB", "512")),
        container_grace_timeout_s=int(os.getenv("CONTAINER_GRACE_TIMEOUT_S", "5")),
        max_output_bytes=int(os.getenv("MAX_OUTPUT_BYTES", "1048576")),
        testdata_dir=os.getenv("TESTDATA_DIR") or None,
    )
