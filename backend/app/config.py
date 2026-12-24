from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", case_sensitive=False, extra="ignore")

    groq_api_key: Optional[str] = None
    database_url: str = "sqlite+aiosqlite:///./algo_trader.db"
    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:3000"]

settings = Settings()
