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
    encryption_key: str = ""
    database_path: str = "/app/data/paralife-ai.db"
    upload_dir: str = "/app/data/uploads"
    max_upload_bytes: int = 25 * 1024 * 1024
    cookie_name: str = "paralife_ai_session"
    cookie_secure: bool = True
    cookie_samesite: str = "lax"
    session_days: int = 14
    app_hosts: str = "localhost,127.0.0.1"
    timezone: str = "Asia/Jakarta"
    ai_timeout_seconds: int = 60
    deepseek_model: str = "deepseek-chat"
    github_token: str = ""
    github_pages_repo: str = "alsetyaardana/notes-alindra"
    github_pages_branch: str = "main"
    blog_publish_utc_offset: str = "+07:00"
    # Public origin this app is reachable at, no trailing slash — used as the
    # OAuth issuer_url/resource_server_url for the MCP server (RFC 8414/9728
    # need a real, externally-reachable absolute URL, not just Host header
    # guesswork). Must be the real https production domain in production.
    public_base_url: str = "http://127.0.0.1:8380"

    @field_validator("app_secret_key")
    @classmethod
    def secret_is_long_enough(cls, value: str) -> str:
        if len(value) < 32:
            raise ValueError("APP_SECRET_KEY minimal 32 karakter")
        return value

    @field_validator("encryption_key")
    @classmethod
    def encryption_key_is_long_enough(cls, value: str) -> str:
        if value and len(value) < 32:
            raise ValueError("ENCRYPTION_KEY minimal 32 karakter jika diisi")
        return value

    @field_validator("cookie_samesite")
    @classmethod
    def cookie_samesite_is_valid(cls, value: str) -> str:
        normalized = value.lower()
        if normalized not in {"lax", "strict", "none"}:
            raise ValueError("COOKIE_SAMESITE harus lax, strict, atau none")
        return normalized

    @property
    def database_url(self) -> str:
        return f"sqlite:///{self.database_path}"

    @property
    def allowed_hosts(self) -> list[str]:
        hosts = [item.strip() for item in self.app_hosts.split(",") if item.strip()]
        return hosts or ["localhost", "127.0.0.1"]

    @property
    def effective_encryption_key(self) -> str:
        return self.encryption_key or self.app_secret_key

    def ensure_directories(self) -> None:
        Path(self.database_path).parent.mkdir(parents=True, exist_ok=True)
        Path(self.upload_dir).mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_directories()
    return settings
