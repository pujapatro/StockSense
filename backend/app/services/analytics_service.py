"""Quant & analytics layer: health score, tax-loss harvesting, beta, correlation."""
from __future__ import annotations

import asyncio
import logging
from typing import Dict, List

import numpy as np
import pandas as pd
import yfinance as yf

logger = logging.getLogger("stocksense.analytics")

NIFTY = "^NSEI"

# Indian equity tax rates (FY 2024-25 onward, post 23-Jul-2024 budget):
STCG_RATE = 0.20   # short-term capital gains on listed equity
LTCG_RATE = 0.125  # long-term capital gains (above ₹1.25L exemption)


# ----------------------------- Health Score -----------------------------
def calculate_health_score(holdings: List[Dict]) -> Dict:
    """Score 0-100 based on concentration, sector spread, and count.

    Each holding dict needs: current_value, sector.
    """
    if not holdings:
        return {
            "score": 0.0,
            "rating": "No Data",
            "factors": {},
            "notes": ["Import a portfolio to compute a health score."],
        }

    total = sum(h["current_value"] for h in holdings) or 1.0
    weights = [h["current_value"] / total for h in holdings]
    max_weight = max(weights)
    count = len(holdings)

    # Sector concentration (Herfindahl on sectors).
    sector_val: Dict[str, float] = {}
    for h in holdings:
        sector_val[h["sector"]] = sector_val.get(h["sector"], 0.0) + h["current_value"]
    sector_weights = [v / total for v in sector_val.values()]
    sector_hhi = sum(w ** 2 for w in sector_weights)  # 1.0 = single sector

    notes: List[str] = []

    # Factor 1: Single-stock concentration (35 pts). Penalise > 20% in one stock.
    if max_weight <= 0.10:
        f_conc = 35.0
    elif max_weight <= 0.20:
        f_conc = 35.0 * (0.20 - max_weight) / 0.10 + 18.0
    else:
        f_conc = max(0.0, 18.0 * (0.40 - max_weight) / 0.20)
    if max_weight > 0.25:
        notes.append(f"High single-stock concentration: {max_weight*100:.1f}% in one holding (cap ~20%).")

    # Factor 2: Number of holdings (25 pts). Sweet spot 15-25.
    if count >= 15:
        f_count = 25.0
    elif count >= 8:
        f_count = 12.0 + (count - 8) * (13.0 / 7.0)
    else:
        f_count = count * (12.0 / 8.0)
    if count < 8:
        notes.append(f"Only {count} holdings — consider broadening for diversification.")

    # Factor 3: Sector diversification (40 pts). Lower HHI = better.
    f_sector = max(0.0, 40.0 * (1 - sector_hhi))
    dominant_sector = max(sector_val.items(), key=lambda kv: kv[1])
    dom_pct = dominant_sector[1] / total * 100
    if dom_pct > 40:
        notes.append(f"Sector concentration: {dom_pct:.0f}% in {dominant_sector[0]}.")

    score = round(f_conc + f_count + f_sector, 1)
    score = max(0.0, min(100.0, score))

    if score >= 80:
        rating = "Excellent"
    elif score >= 65:
        rating = "Good"
    elif score >= 45:
        rating = "Moderate"
    else:
        rating = "Needs Attention"

    if not notes:
        notes.append("Portfolio looks reasonably diversified.")

    return {
        "score": score,
        "rating": rating,
        "factors": {
            "concentration": round(f_conc, 1),
            "holdings_count": round(f_count, 1),
            "sector_diversification": round(f_sector, 1),
            "max_single_weight_pct": round(max_weight * 100, 1),
            "dominant_sector_pct": round(dom_pct, 1),
        },
        "notes": notes,
    }


# ----------------------------- Tax Harvesting -----------------------------
def get_tax_harvesting(holdings: List[Dict]) -> Dict:
    """Identify loss-making holdings whose losses can offset capital gains.

    Each holding dict needs: ticker, company_name, quantity, pnl_absolute, pnl_percentage, purchase_date.
    """
    from datetime import datetime, timezone
    candidates: List[Dict] = []
    total_loss = 0.0
    estimated_saving = 0.0

    for h in holdings:
        if h["pnl_absolute"] < 0:
            loss = abs(h["pnl_absolute"])
            total_loss += loss
            
            p_date = h.get("purchase_date")
            if p_date:
                # Differentiate STCG vs LTCG (365 days threshold)
                if p_date.tzinfo:
                    now = datetime.now(timezone.utc)
                else:
                    now = datetime.now()
                days = (now - p_date).days
                if days > 365:
                    gain_type = "LTCG"
                    rate = LTCG_RATE
                else:
                    gain_type = "STCG"
                    rate = STCG_RATE
            else:
                gain_type = "N/A (holding period unknown)"
                rate = STCG_RATE  # conservative default
                
            saving = loss * rate
            estimated_saving += saving

            candidates.append(
                {
                    "ticker": h["ticker"],
                    "company_name": h["company_name"],
                    "quantity": h["quantity"],
                    "pnl_absolute": round(h["pnl_absolute"], 2),
                    "pnl_percentage": round(h["pnl_percentage"], 2),
                    "potential_saving": round(saving, 2),
                    "gain_type": gain_type,
                }
            )

    candidates.sort(key=lambda c: c["pnl_absolute"])  # biggest losses first

    return {
        "total_unrealized_loss": round(total_loss, 2),
        "estimated_tax_saving": round(estimated_saving, 2),
        "candidates": candidates,
        "disclaimer": (
            "Tax-loss harvesting estimates assume losses offset short-term capital gains "
            "taxed at 20% or long-term capital gains taxed at 12.5%. Actual benefit depends on your "
            "holding period (STCG vs LTCG), realised gains, and applicable exemptions. This is "
            "informational only — consult a tax professional."
        ),
    }


# ----------------------------- Beta & Correlation -----------------------------
def _sync_beta_correlation(tickers: List[str], weights: Dict[str, float]) -> Dict:
    """Blocking computation of portfolio beta vs Nifty 50 and correlation matrix."""
    if not tickers:
        return {
            "portfolio_beta": 0.0,
            "benchmark": NIFTY,
            "betas": {},
            "correlation_matrix": {},
            "tickers": [],
        }

    symbols = list(dict.fromkeys(tickers))  # de-dup, keep order
    download_list = symbols + [NIFTY]

    try:
        raw = yf.download(
            tickers=" ".join(download_list),
            period="1y",
            interval="1d",
            progress=False,
            group_by="ticker",
            auto_adjust=True,
            threads=True,
        )
    except Exception as exc:
        logger.error("Beta download failed: %s", exc)
        raw = None

    # Build a clean Close-price frame.
    closes = pd.DataFrame()
    if raw is not None and not raw.empty:
        for sym in download_list:
            try:
                if len(download_list) == 1:
                    series = raw["Close"]
                else:
                    series = raw[sym]["Close"]
                closes[sym] = series
            except (KeyError, TypeError):
                continue

    if closes.empty or NIFTY not in closes.columns:
        return {
            "portfolio_beta": 0.0,
            "benchmark": NIFTY,
            "betas": {s: 0.0 for s in symbols},
            "correlation_matrix": {},
            "tickers": symbols,
        }

    returns = closes.pct_change().dropna(how="all")
    market_ret = returns[NIFTY].dropna()
    market_var = float(np.var(market_ret)) if len(market_ret) > 1 else 0.0

    betas: Dict[str, float] = {}
    for sym in symbols:
        if sym not in returns.columns:
            betas[sym] = 0.0
            continue
        joined = pd.concat([returns[sym], market_ret], axis=1, join="inner").dropna()
        if len(joined) < 2 or market_var == 0:
            betas[sym] = 0.0
            continue
        cov = float(np.cov(joined.iloc[:, 0], joined.iloc[:, 1])[0][1])
        betas[sym] = round(cov / market_var, 3) if market_var else 0.0

    # Weighted portfolio beta (normalise weights over available tickers).
    total_w = sum(weights.get(s, 0.0) for s in symbols) or 1.0
    portfolio_beta = round(
        sum(betas.get(s, 0.0) * (weights.get(s, 0.0) / total_w) for s in symbols), 3
    )

    # Correlation matrix among holdings only (exclude benchmark).
    holding_returns = returns[[s for s in symbols if s in returns.columns]].dropna()
    corr_matrix: Dict[str, Dict[str, float]] = {}
    if not holding_returns.empty and holding_returns.shape[1] >= 1:
        corr = holding_returns.corr()
        for a in corr.index:
            corr_matrix[a] = {b: round(float(corr.loc[a, b]), 3) for b in corr.columns}

    return {
        "portfolio_beta": portfolio_beta,
        "benchmark": NIFTY,
        "betas": betas,
        "correlation_matrix": corr_matrix,
        "tickers": symbols,
    }


async def calculate_beta_and_correlation(tickers: List[str], weights: Dict[str, float]) -> Dict:
    """Async wrapper for beta/correlation computation."""
    return await asyncio.to_thread(_sync_beta_correlation, tickers, weights)


# ----------------------------- Watchlist signals -----------------------------
def _sync_signal(ticker: str) -> Dict:
    """Compute a Strong Buy/Buy/Hold/Sell signal from price vs 50-day MA, plus analyst targets."""
    tk = yf.Ticker(ticker)
    try:
        hist = tk.history(period="6mo", interval="1d", auto_adjust=True)
    except Exception as exc:
        logger.error("Signal fetch failed for %s: %s", ticker, exc)
        hist = None

    # Try to fetch analyst targets
    target_low = None
    target_high = None
    target_mean = None
    try:
        info = getattr(tk, "info", {})
        if info:
            target_low = info.get("targetLowPrice") or info.get("targetLow")
            target_high = info.get("targetHighPrice") or info.get("targetHigh")
            target_mean = info.get("targetMeanPrice") or info.get("targetMean")
    except Exception as exc:
        logger.warning("Failed to fetch analyst targets for %s: %s", ticker, exc)

    if hist is None or hist.empty or "Close" not in hist:
        return {
            "current_price": 0.0,
            "ma_50": 0.0,
            "signal": "No Data",
            "rationale": "Insufficient price history.",
            "target_low": target_low,
            "target_high": target_high,
            "target_mean": target_mean,
        }

    close = hist["Close"].dropna()
    current = float(close.iloc[-1])
    ma_50 = float(close.rolling(window=50).mean().iloc[-1]) if len(close) >= 50 else float(close.mean())

    diff_pct = ((current - ma_50) / ma_50 * 100) if ma_50 else 0.0

    if diff_pct >= 5:
        signal = "Strong Buy"
        rationale = f"Price is {diff_pct:.1f}% above its 50-day MA — strong upward momentum."
    elif diff_pct >= 1:
        signal = "Buy"
        rationale = f"Price is {diff_pct:.1f}% above its 50-day MA — mild bullish trend."
    elif diff_pct <= -5:
        signal = "Strong Sell"
        rationale = f"Price is {abs(diff_pct):.1f}% below its 50-day MA — strong downward momentum."
    elif diff_pct <= -1:
        signal = "Sell"
        rationale = f"Price is {abs(diff_pct):.1f}% below its 50-day MA — mild bearish trend."
    else:
        signal = "Hold"
        rationale = f"Price is near its 50-day MA ({diff_pct:+.1f}%) — no clear trend."

    return {
        "current_price": round(current, 2),
        "ma_50": round(ma_50, 2),
        "signal": signal,
        "rationale": rationale,
        "target_low": round(target_low, 2) if target_low else None,
        "target_high": round(target_high, 2) if target_high else None,
        "target_mean": round(target_mean, 2) if target_mean else None,
    }


async def get_watchlist_signal(ticker: str) -> Dict:
    return await asyncio.to_thread(_sync_signal, ticker)
