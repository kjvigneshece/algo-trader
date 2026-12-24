from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from pydantic import BaseModel
from typing import Dict
from app.database import get_db
from app.models import AppSetting

router = APIRouter(prefix="/api/settings", tags=["settings"])

ALLOWED_KEYS = {
    "cfg_angel_api_key",
    "cfg_angel_client_id",
    "cfg_angel_password",
    "cfg_angel_totp_secret",
    "cfg_zerodha_api_key",
    "cfg_zerodha_api_secret",
    "cfg_default_symbol",
    "cfg_default_qty",
    "cfg_default_interval",
    "cfg_default_confidence",
    "cfg_groq_api_key",
    # cfg_backend_url is intentionally excluded — it is device-specific (Cloudflare tunnel)
}

class SettingsPayload(BaseModel):
    settings: Dict[str, str]

@router.get("")
async def get_settings(db: AsyncSession = Depends(get_db)):
    rows = await db.execute(select(AppSetting))
    return {r.key: r.value for r in rows.scalars().all()}

@router.post("")
async def save_settings(payload: SettingsPayload, db: AsyncSession = Depends(get_db)):
    for key, value in payload.settings.items():
        if key not in ALLOWED_KEYS:
            continue
        if value.strip():
            existing = await db.get(AppSetting, key)
            if existing:
                existing.value = value.strip()
            else:
                db.add(AppSetting(key=key, value=value.strip()))
        else:
            await db.execute(delete(AppSetting).where(AppSetting.key == key))
    await db.commit()
    rows = await db.execute(select(AppSetting))
    return {r.key: r.value for r in rows.scalars().all()}
