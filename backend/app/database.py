"""Async SQLAlchemy 2.0 database setup (asyncpg + PostgreSQL)."""
from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import (
    AsyncAttrs,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from .config import settings

# echo=False keeps logs clean; flip to True to see emitted SQL while debugging.
engine = create_async_engine(settings.DATABASE_URL, echo=False, future=True, pool_pre_ping=True)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


class Base(AsyncAttrs, DeclarativeBase):
    """Declarative base for all ORM models."""
    pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency that yields a database session per request."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


from sqlalchemy import text

async def init_db() -> None:
    """Create all tables. Imports models so they register on Base.metadata."""
    from . import models  # noqa: F401  (ensures models are imported/registered)

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        # Dynamic migrations: ensure newly added columns are present in holdings table
        await conn.execute(text("ALTER TABLE holdings ADD COLUMN IF NOT EXISTS day_change_abs FLOAT DEFAULT 0.0;"))
        await conn.execute(text("ALTER TABLE holdings ADD COLUMN IF NOT EXISTS day_change_pct FLOAT DEFAULT 0.0;"))
        await conn.execute(text("ALTER TABLE holdings ADD COLUMN IF NOT EXISTS purchase_date TIMESTAMP WITH TIME ZONE NULL;"))
