from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional
import os

# Absolute path so the DB is always at backend/algo_trader.db
# regardless of which directory uvicorn is started from.
_BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_DEFAULT_DB = f"sqlite+aiosqlite:///{_BACKEND_DIR}/algo_trader.db"

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", case_sensitive=False, extra="ignore")

    groq_api_key: Optional[str] = None
    database_url: str = _DEFAULT_DB
    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:3000"]

settings = Settings()
