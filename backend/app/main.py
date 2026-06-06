"""StockSense FastAPI application entrypoint."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from passlib.context import CryptContext
from sqlalchemy import select

from .api.routes import router
from .config import settings
from .database import AsyncSessionLocal, init_db
from .models import User
from .scheduler import refresh_all_prices, start_scheduler, stop_scheduler

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
)
logger = logging.getLogger("stocksense.main")

pwd_context = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")


async def seed_demo_user() -> None:
    """Create the single demo user if it does not already exist."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(User).where(User.email == settings.DEMO_EMAIL))
        if result.scalar_one_or_none() is None:
            user = User(
                email=settings.DEMO_EMAIL,
                hashed_password=pwd_context.hash(settings.DEMO_PASSWORD),
            )
            db.add(user)
            await db.commit()
            logger.info("Seeded demo user: %s", settings.DEMO_EMAIL)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # --- startup ---
    logger.info("Starting StockSense backend…")
    await init_db()
    await seed_demo_user()
    start_scheduler()
    # Kick off an initial price refresh in the background (non-blocking).
    try:
        await refresh_all_prices()
    except Exception as exc:
        logger.warning("Initial price refresh skipped: %s", exc)
    yield
    # --- shutdown ---
    stop_scheduler()
    logger.info("StockSense backend stopped.")


app = FastAPI(
    title="StockSense API",
    description="AI-powered portfolio analytics for Indian retail investors.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api")


@app.get("/", tags=["health"])
async def root():
    return {"name": "StockSense API", "status": "ok", "docs": "/docs"}


@app.get("/api/health", tags=["health"])
async def health():
    return {
        "status": "healthy",
        "ai_configured": bool(settings.GEMINI_API_KEY.strip() if settings.GEMINI_API_KEY else False),
        "price_refresh_minutes": settings.PRICE_REFRESH_MINUTES,
    }
