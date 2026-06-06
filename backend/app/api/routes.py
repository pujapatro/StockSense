"""All REST endpoints for StockSense."""
from __future__ import annotations

import asyncio
import logging
import uuid
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, Header
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..database import get_db
from ..models import Holding, Portfolio, User, Watchlist, UserSession, Alert
from ..schemas import (
    ChatRequest,
    ChatResponse,
    DashboardResponse,
    HealthScore,
    HoldingOut,
    ImportResponse,
    NewsItem,
    PortfolioSummary,
    QuantResponse,
    TaxHarvestResponse,
    WatchlistCreate,
    WatchlistSignal,
    UserCreate,
    UserLogin,
    AuthResponse,
    AlertOut,
)
from ..services import ai_service, analytics_service, news_service, portfolio_service

logger = logging.getLogger("stocksense.api")
router = APIRouter()


# --------- session-based token authentication ---------
async def get_current_user_id(
    authorization: str = Header(default=None),
    db: AsyncSession = Depends(get_db)
) -> int:
    if not authorization or not authorization.startswith("Bearer "):
        # Fallback to seeded demo user to make first run/dev seamless if not configured
        result = await db.execute(select(User).where(User.email == settings.DEMO_EMAIL))
        user = result.scalar_one_or_none()
        if user is None:
            raise HTTPException(status_code=401, detail="Authentication required")
        return user.id

    token = authorization.replace("Bearer ", "").strip()
    result = await db.execute(select(UserSession).where(UserSession.token == token))
    session = result.scalar_one_or_none()
    if session is None:
        raise HTTPException(status_code=401, detail="Session expired or invalid")
    return session.user_id


# Passlib CryptContext for password verification and hashing
from passlib.context import CryptContext
pwd_context = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")


@router.post("/auth/register", response_model=AuthResponse, tags=["auth"])
async def register(payload: UserCreate, db: AsyncSession = Depends(get_db)):
    stmt = select(User).where(User.email == payload.email)
    existing = (await db.execute(stmt)).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    hashed = pwd_context.hash(payload.password)
    user = User(email=payload.email, hashed_password=hashed)
    db.add(user)
    await db.commit()
    await db.refresh(user)

    token = str(uuid.uuid4())
    session = UserSession(user_id=user.id, token=token)
    db.add(session)
    await db.commit()

    return AuthResponse(token=token, email=user.email)


@router.post("/auth/login", response_model=AuthResponse, tags=["auth"])
async def login(payload: UserLogin, db: AsyncSession = Depends(get_db)):
    stmt = select(User).where(User.email == payload.email)
    user = (await db.execute(stmt)).scalar_one_or_none()
    if not user or not pwd_context.verify(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    # Create new session
    token = str(uuid.uuid4())
    session = UserSession(user_id=user.id, token=token)
    db.add(session)
    await db.commit()

    return AuthResponse(token=token, email=user.email)


@router.get("/alerts", response_model=List[AlertOut], tags=["alerts"])
async def get_alerts(
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    stmt = (
        select(Alert)
        .where(Alert.user_id == user_id, Alert.is_read == False)
        .order_by(Alert.triggered_at.desc())
    )
    result = await db.execute(stmt)
    return list(result.scalars().all())


@router.post("/alerts/{alert_id}/read", tags=["alerts"])
async def mark_alert_as_read(
    alert_id: int,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    stmt = select(Alert).where(Alert.id == alert_id, Alert.user_id == user_id)
    result = await db.execute(stmt)
    alert = result.scalar_one_or_none()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.is_read = True
    await db.commit()
    return {"message": "Alert marked as read", "id": alert_id}



async def _get_or_create_portfolio(db: AsyncSession, user_id: int) -> Portfolio:
    result = await db.execute(select(Portfolio).where(Portfolio.user_id == user_id))
    portfolio = result.scalars().first()
    if portfolio is None:
        portfolio = Portfolio(user_id=user_id, name="My Portfolio", broker="Groww")
        db.add(portfolio)
        await db.commit()
        await db.refresh(portfolio)
    return portfolio


async def _load_holdings(db: AsyncSession, user_id: int) -> List[Holding]:
    stmt = (
        select(Holding)
        .join(Portfolio, Holding.portfolio_id == Portfolio.id)
        .where(Portfolio.user_id == user_id)
        .order_by(Holding.current_value.desc())
    )
    result = await db.execute(stmt)
    return list(result.scalars().all())


# ----------------------------- Portfolio import -----------------------------
@router.post("/portfolio/import", response_model=ImportResponse, tags=["portfolio"])
async def import_portfolio(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a .csv file.")

    content = await file.read()
    try:
        parsed = portfolio_service.parse_groww_csv(content)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    portfolio = await _get_or_create_portfolio(db, user_id)

    # Clear existing holdings for an idempotent re-import.
    await db.execute(delete(Holding).where(Holding.portfolio_id == portfolio.id))
    await db.commit()

    tickers = [p["ticker"] for p in parsed]
    prices = await portfolio_service.fetch_prices(tickers)

    imported, skipped = 0, 0
    for p in parsed:
        p_data = prices.get(p["ticker"], {})
        price = p_data.get("price", 0.0)
        # If we lack an avg buy price, default it to current price (P&L = 0).
        avg = p["avg_buy_price"] if p["avg_buy_price"] > 0 else price
        metrics = portfolio_service.calculate_metrics(p["quantity"], avg, price)
        sector = await portfolio_service.fetch_sector(p["ticker"])

        holding = Holding(
            portfolio_id=portfolio.id,
            ticker=p["ticker"],
            company_name=p["company_name"],
            quantity=p["quantity"],
            avg_buy_price=round(avg, 2),
            current_price=price,
            sector=sector,
            day_change_abs=p_data.get("day_change_abs", 0.0),
            day_change_pct=p_data.get("day_change_pct", 0.0),
            purchase_date=p.get("purchase_date"),
            **metrics,
        )
        db.add(holding)
        imported += 1

    await db.commit()
    holdings = await _load_holdings(db, user_id)
    return ImportResponse(
        message=f"Imported {imported} holdings.",
        imported=imported,
        skipped=skipped,
        holdings=[HoldingOut.model_validate(h) for h in holdings],
    )


# ----------------------------- Dashboard -----------------------------
def _build_summary(holdings: List[Holding]) -> PortfolioSummary:
    total_invested = sum(h.invested_value for h in holdings)
    total_current = sum(h.current_value for h in holdings)
    total_pnl = total_current - total_invested
    pnl_pct = (total_pnl / total_invested * 100) if total_invested > 0 else 0.0

    total_day_change_abs = sum(h.quantity * h.day_change_abs for h in holdings)
    prev_total_current = total_current - total_day_change_abs
    total_day_change_pct = (total_day_change_abs / prev_total_current * 100) if prev_total_current > 0 else 0.0

    return PortfolioSummary(
        total_invested=round(total_invested, 2),
        total_current=round(total_current, 2),
        total_pnl=round(total_pnl, 2),
        total_pnl_percentage=round(pnl_pct, 2),
        holdings_count=len(holdings),
        day_change=round(total_day_change_pct, 2),
        day_change_abs=round(total_day_change_abs, 2),
        day_change_pct=round(total_day_change_pct, 2),
    )


@router.get("/dashboard", response_model=DashboardResponse, tags=["portfolio"])
async def get_dashboard(
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    holdings = await _load_holdings(db, user_id)
    summary = _build_summary(holdings)

    total_current = sum(h.current_value for h in holdings) or 1.0
    sector_alloc: dict[str, float] = {}
    for h in holdings:
        sector_alloc[h.sector] = sector_alloc.get(h.sector, 0.0) + h.current_value
    sector_alloc = {k: round(v / total_current * 100, 2) for k, v in sector_alloc.items()}

    health = analytics_service.calculate_health_score(
        [{"current_value": h.current_value, "sector": h.sector} for h in holdings]
    )

    return DashboardResponse(
        summary=summary,
        holdings=[HoldingOut.model_validate(h) for h in holdings],
        sector_allocation=sector_alloc,
        health_score=HealthScore(**health),
    )


@router.post("/portfolio/refresh", tags=["portfolio"])
async def refresh_prices(
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    holdings = await _load_holdings(db, user_id)
    if not holdings:
        return {"message": "No holdings to refresh.", "updated": 0}

    prices = await portfolio_service.fetch_prices([h.ticker for h in holdings])
    updated = 0
    for h in holdings:
        p_data = prices.get(h.ticker)
        if p_data:
            price = p_data.get("price", 0.0)
            if price > 0:
                h.current_price = price
                h.day_change_abs = p_data.get("day_change_abs", 0.0)
                h.day_change_pct = p_data.get("day_change_pct", 0.0)
                metrics = portfolio_service.calculate_metrics(h.quantity, h.avg_buy_price, price)
                h.current_value = metrics["current_value"]
                h.pnl_absolute = metrics["pnl_absolute"]
                h.pnl_percentage = metrics["pnl_percentage"]
                if h.sector == "Unknown" or not h.sector:
                    h.sector = await portfolio_service.fetch_sector(h.ticker)
                updated += 1
    await db.commit()
    return {"message": "Prices refreshed.", "updated": updated}


# ----------------------------- Portfolio History -----------------------------
@router.get("/portfolio/history", tags=["portfolio"])
async def portfolio_history(
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    holdings = await _load_holdings(db, user_id)
    if not holdings:
        return []
    history = await portfolio_service.get_portfolio_history_data(holdings)
    return history


# ----------------------------- Analytics -----------------------------
@router.get("/analytics/tax-harvesting", response_model=TaxHarvestResponse, tags=["analytics"])
async def tax_harvesting(
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    holdings = await _load_holdings(db, user_id)
    result = analytics_service.get_tax_harvesting(
        [
            {
                "ticker": h.ticker,
                "company_name": h.company_name,
                "quantity": h.quantity,
                "pnl_absolute": h.pnl_absolute,
                "pnl_percentage": h.pnl_percentage,
                "purchase_date": h.purchase_date,
            }
            for h in holdings
        ]
    )
    return TaxHarvestResponse(**result)


@router.get("/analytics/quant", response_model=QuantResponse, tags=["analytics"])
async def quant_metrics(
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    holdings = await _load_holdings(db, user_id)
    if not holdings:
        raise HTTPException(status_code=404, detail="No holdings found. Import a portfolio first.")

    total = sum(h.current_value for h in holdings) or 1.0
    weights = {h.ticker: h.current_value / total for h in holdings}
    result = await analytics_service.calculate_beta_and_correlation(
        [h.ticker for h in holdings], weights
    )
    return QuantResponse(**result)


# ----------------------------- AI Chat -----------------------------
@router.post("/ai/chat", response_model=ChatResponse, tags=["ai"])
async def ai_chat(
    payload: ChatRequest,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    answer, grounded = await ai_service.chat_with_portfolio(db, user_id, payload.query, payload.history)
    return ChatResponse(answer=answer, grounded=grounded)


# ----------------------------- Holding Signal -----------------------------
@router.get("/holdings/{ticker}/signal", response_model=WatchlistSignal, tags=["portfolio"])
async def get_holding_signal(
    ticker: str,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    res = await analytics_service.get_watchlist_signal(ticker)
    return WatchlistSignal(
        id=0,
        ticker=ticker,
        target_price=0.0,
        current_price=res.get("current_price", 0.0),
        ma_50=res.get("ma_50", 0.0),
        signal=res.get("signal", "No Data"),
        rationale=res.get("rationale", ""),
        target_low=res.get("target_low"),
        target_high=res.get("target_high"),
        target_mean=res.get("target_mean")
    )


# ----------------------------- Watchlist -----------------------------
@router.get("/watchlist", response_model=List[WatchlistSignal], tags=["watchlist"])
async def get_watchlist(
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    result = await db.execute(select(Watchlist).where(Watchlist.user_id == user_id))
    items = list(result.scalars().all())
    if not items:
        return []

    tasks = [analytics_service.get_watchlist_signal(item.ticker) for item in items]
    signals = await asyncio.gather(*tasks)

    out: List[WatchlistSignal] = []
    for item, sig in zip(items, signals):
        out.append(
            WatchlistSignal(
                id=item.id,
                ticker=item.ticker,
                target_price=item.target_price,
                current_price=sig["current_price"],
                ma_50=sig["ma_50"],
                signal=sig["signal"],
                rationale=sig["rationale"],
            )
        )
    return out


@router.post("/watchlist", response_model=WatchlistSignal, tags=["watchlist"])
async def add_to_watchlist(
    payload: WatchlistCreate,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    ticker = payload.ticker.strip().upper()
    if not (ticker.endswith(".NS") or ticker.endswith(".BO")):
        ticker = f"{ticker}.NS"

    existing = await db.execute(
        select(Watchlist).where(Watchlist.user_id == user_id, Watchlist.ticker == ticker)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail=f"{ticker} is already in your watchlist.")

    item = Watchlist(user_id=user_id, ticker=ticker, target_price=payload.target_price)
    db.add(item)
    await db.commit()
    await db.refresh(item)

    sig = await analytics_service.get_watchlist_signal(ticker)
    return WatchlistSignal(
        id=item.id,
        ticker=ticker,
        target_price=item.target_price,
        current_price=sig["current_price"],
        ma_50=sig["ma_50"],
        signal=sig["signal"],
        rationale=sig["rationale"],
    )


@router.delete("/watchlist/{item_id}", tags=["watchlist"])
async def remove_from_watchlist(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    result = await db.execute(
        select(Watchlist).where(Watchlist.id == item_id, Watchlist.user_id == user_id)
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Watchlist item not found.")
    await db.delete(item)
    await db.commit()
    return {"message": "Removed from watchlist.", "id": item_id}


# ----------------------------- News -----------------------------
@router.get("/news", response_model=List[NewsItem], tags=["news"])
async def market_news(limit: int = 20):
    items = await news_service.get_market_news(limit=limit)
    return [NewsItem(**i) for i in items]
