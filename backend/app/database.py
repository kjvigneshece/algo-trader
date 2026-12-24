from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy import text
from app.config import settings

engine = create_async_engine(settings.database_url, echo=False)
AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

class Base(DeclarativeBase):
    pass

async def get_db():
    async with AsyncSessionLocal() as session:
        yield session

async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)  # creates app_settings if missing
        try:
            await conn.execute(text("ALTER TABLE paper_orders ADD COLUMN order_type VARCHAR DEFAULT 'MARKET'"))
        except Exception:
            pass
        try:
            await conn.execute(text("ALTER TABLE paper_orders ADD COLUMN validity VARCHAR DEFAULT 'DAY'"))
        except Exception:
            pass
        try:
            await conn.execute(text("ALTER TABLE paper_orders ADD COLUMN placed_at_price REAL"))
        except Exception:
            pass
