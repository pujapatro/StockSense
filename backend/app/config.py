"""Application configuration loaded from environment variables."""
from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # --- Database ---
    # Local default points to localhost; docker-compose overrides DB host to "db".
    DATABASE_URL: str = "postgresql+asyncpg://stocksense:stocksense@localhost:5432/stocksense"

    # --- AI ---
    # If empty, the AI endpoints degrade gracefully with an explanatory message.
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"

    # --- News ---
    # Optional. If empty, the app falls back to free RSS feeds (no key required).
    NEWSAPI_KEY: str = ""

    # --- Scheduler ---
    PRICE_REFRESH_MINUTES: int = 15

    # --- CORS ---
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000,http://localhost"

    # --- Demo seed user ---
    DEMO_EMAIL: str = "demo@stocksense.com"
    DEMO_PASSWORD: str = "demo1234"

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
