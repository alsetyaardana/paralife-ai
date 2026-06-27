from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Paralife AI"
    app_env: str = "production"
    app_secret_key: str
    database_path: str = "/app/data/paralife-ai.db"
    upload_dir: str = "/app/data/uploads"
    max_upload_bytes: int = 25 * 1024 * 1024
    cookie_name: str = "paralife_ai_session"
    cookie_secure: bool = True
    session_days: int = 14
    app_hosts: str = "localhost,127.0.0.1"
    timezone: str = "Asia/Jakarta"
    ai_timeout_seconds: int = 60
    deepseek_api_key: str = ""
    deepseek_model: str = "deepseek-chat"

    @field_validator("app_secret_key")
    @classmethod
    def secret_is_long_enough(cls, value: str) -> str:
        if len(value) < 32:
            raise ValueError("APP_SECRET_KEY minimal 32 karakter")
        return value

    @property
    def database_url(self) -> str:
        return f"sqlite:///{self.database_path}"

    @property
    def allowed_hosts(self) -> list[str]:
        hosts = [item.strip() for item in self.app_hosts.split(",") if item.strip()]
        return hosts or ["localhost", "127.0.0.1"]

    def ensure_directories(self) -> None:
        Path(self.database_path).parent.mkdir(parents=True, exist_ok=True)
        Path(self.upload_dir).mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_directories()
    return settings
