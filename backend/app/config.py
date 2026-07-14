from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[1]
ENV_FILE = BASE_DIR / ".env"


class Settings(BaseSettings):
    DATABASE_URL: str
    REDIS_URL: str = "redis://redis:6379/0"
    SECRET_KEY: str
    STORAGE_PATH: str = "/vault"
    CORS_ORIGINS: str = "http://localhost:5173"
    PUBLIC_APP_URL: str | None = None
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7
    ALGORITHM: str = "HS256"

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @model_validator(mode="after")
    def resolve_local_paths(self):
        if self.DATABASE_URL.startswith("sqlite:///"):
            sqlite_path = self.DATABASE_URL.removeprefix("sqlite:///")
            if sqlite_path and sqlite_path != ":memory:" and not Path(sqlite_path).is_absolute():
                resolved_db_path = (BASE_DIR / sqlite_path).resolve().as_posix()
                self.DATABASE_URL = f"sqlite:///{resolved_db_path}"

        if self.STORAGE_PATH and not Path(self.STORAGE_PATH).is_absolute():
            self.STORAGE_PATH = str((BASE_DIR / self.STORAGE_PATH).resolve())

        return self


settings = Settings()
