"""APScheduler background job that refreshes holding prices every N minutes."""
from __future__ import annotations

import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy import select

from .config import settings
from .database import AsyncSessionLocal
from .models import Holding
from .services import portfolio_service

logger = logging.getLogger("stocksense.scheduler")

scheduler = AsyncIOScheduler()


from .models import Holding, Watchlist, Alert

async def refresh_all_prices() -> None:
    """Fetch live prices for every holding and recompute its metrics."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Holding))
        holdings = list(result.scalars().all())
        if not holdings:
            logger.info("Price refresh: no holdings to update.")
            return

        tickers = [h.ticker for h in holdings]
        prices = await portfolio_service.fetch_prices(tickers)

        updated = 0
        for h in holdings:
            p_data = prices.get(h.ticker)
            if p_data:
                price = p_data.get("price", 0.0)
                if price > 0:
                    h.current_price = price
                    h.day_change_abs = p_data.get("day_change_abs", 0.0)
                    h.day_change_pct = p_data.get("day_change_pct", 0.0)
                    metrics = portfolio_service.calculate_metrics(
                        h.quantity, h.avg_buy_price, price
                    )
                    h.current_value = metrics["current_value"]
                    h.pnl_absolute = metrics["pnl_absolute"]
                    h.pnl_percentage = metrics["pnl_percentage"]
                    if h.sector == "Unknown" or not h.sector:
                        h.sector = await portfolio_service.fetch_sector(h.ticker)
                    updated += 1

        await db.commit()
        logger.info("Price refresh complete: %d/%d holdings updated.", updated, len(holdings))


async def check_watchlist_alerts() -> None:
    """Check watchlist items against current prices and generate alerts."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Watchlist))
        items = list(result.scalars().all())
        if not items:
            return

        tickers = list(set(item.ticker for item in items))
        prices = await portfolio_service.fetch_prices(tickers)

        alerts_added = 0
        for item in items:
            p_data = prices.get(item.ticker)
            if p_data:
                current_price = p_data.get("price", 0.0)
                target = item.target_price
                if target > 0 and current_price > 0:
                    # Trigger alert if the price is within 1.5% of target or crosses it
                    if abs(current_price - target) / target <= 0.015:
                        alert_msg = f"{item.ticker} has met/crossed your target of ₹{target:.2f}. Current price: ₹{current_price:.2f}."
                        # Check for existing unread alert
                        stmt = select(Alert).where(
                            Alert.user_id == item.user_id,
                            Alert.ticker == item.ticker,
                            Alert.is_read == False
                        )
                        existing_alert = (await db.execute(stmt)).scalars().first()
                        if not existing_alert:
                            alert = Alert(
                                user_id=item.user_id,
                                ticker=item.ticker,
                                message=alert_msg
                            )
                            db.add(alert)
                            alerts_added += 1

        if alerts_added > 0:
            await db.commit()
            logger.info("Watchlist alerts check: triggered %d new alerts.", alerts_added)


def start_scheduler() -> None:
    if scheduler.running:
        return
    scheduler.add_job(
        refresh_all_prices,
        trigger="interval",
        minutes=settings.PRICE_REFRESH_MINUTES,
        id="refresh_prices",
        replace_existing=True,
        max_instances=1,
        coalesce=True,
    )
    scheduler.add_job(
        check_watchlist_alerts,
        trigger="interval",
        minutes=5,
        id="check_alerts",
        replace_existing=True,
        max_instances=1,
        coalesce=True,
    )
    scheduler.start()
    logger.info("Scheduler started: refreshing prices every %d minutes.", settings.PRICE_REFRESH_MINUTES)


def stop_scheduler() -> None:
    if scheduler.running:
        scheduler.shutdown(wait=False)
        logger.info("Scheduler stopped.")
