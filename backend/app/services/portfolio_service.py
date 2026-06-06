"""Portfolio engine: parse Groww CSV, fetch live prices, compute metrics."""
from __future__ import annotations

import asyncio
import io
import logging
from typing import Dict, List, Optional

import pandas as pd
import yfinance as yf

logger = logging.getLogger("stocksense.portfolio")

# --- Common Groww/NSE name -> Yahoo Finance ticker map (extend freely) ---
NAME_TO_TICKER: Dict[str, str] = {
    "RELIANCE INDUSTRIES": "RELIANCE.NS",
    "RELIANCE": "RELIANCE.NS",
    "TATA CONSULTANCY SERVICES": "TCS.NS",
    "TCS": "TCS.NS",
    "INFOSYS": "INFY.NS",
    "HDFC BANK": "HDFCBANK.NS",
    "ICICI BANK": "ICICIBANK.NS",
    "STATE BANK OF INDIA": "SBIN.NS",
    "SBI": "SBIN.NS",
    "HINDUSTAN UNILEVER": "HINDUNILVR.NS",
    "ITC": "ITC.NS",
    "LARSEN & TOUBRO": "LT.NS",
    "L&T": "LT.NS",
    "AXIS BANK": "AXISBANK.NS",
    "KOTAK MAHINDRA BANK": "KOTAKBANK.NS",
    "BHARTI AIRTEL": "BHARTIARTL.NS",
    "ASIAN PAINTS": "ASIANPAINT.NS",
    "MARUTI SUZUKI": "MARUTI.NS",
    "MARUTI SUZUKI INDIA": "MARUTI.NS",
    "TITAN COMPANY": "TITAN.NS",
    "TITAN": "TITAN.NS",
    "SUN PHARMACEUTICAL": "SUNPHARMA.NS",
    "SUN PHARMA": "SUNPHARMA.NS",
    "WIPRO": "WIPRO.NS",
    "TECH MAHINDRA": "TECHM.NS",
    "HCL TECHNOLOGIES": "HCLTECH.NS",
    "BAJAJ FINANCE": "BAJFINANCE.NS",
    "BAJAJ FINSERV": "BAJAJFINSV.NS",
    "TATA MOTORS": "TATAMOTORS.NS",
    "TATA STEEL": "TATASTEEL.NS",
    "ADANI ENTERPRISES": "ADANIENT.NS",
    "ADANI PORTS": "ADANIPORTS.NS",
    "NTPC": "NTPC.NS",
    "POWER GRID": "POWERGRID.NS",
    "POWER GRID CORPORATION": "POWERGRID.NS",
    "ULTRATECH CEMENT": "ULTRACEMCO.NS",
    "NESTLE INDIA": "NESTLEIND.NS",
    "JSW STEEL": "JSWSTEEL.NS",
    "COAL INDIA": "COALINDIA.NS",
    "ONGC": "ONGC.NS",
    "OIL & NATURAL GAS CORPORATION": "ONGC.NS",
    "GRASIM INDUSTRIES": "GRASIM.NS",
    "DR REDDYS LABORATORIES": "DRREDDY.NS",
    "CIPLA": "CIPLA.NS",
    "DIVIS LABORATORIES": "DIVISLAB.NS",
    "EICHER MOTORS": "EICHERMOT.NS",
    "HERO MOTOCORP": "HEROMOTOCO.NS",
    "BAJAJ AUTO": "BAJAJ-AUTO.NS",
    "MAHINDRA & MAHINDRA": "M&M.NS",
    "BRITANNIA INDUSTRIES": "BRITANNIA.NS",
    "INDUSIND BANK": "INDUSINDBK.NS",
    "TATA CONSUMER PRODUCTS": "TATACONSUM.NS",
    "APOLLO HOSPITALS": "APOLLOHOSP.NS",
    "HDFC LIFE INSURANCE": "HDFCLIFE.NS",
    "SBI LIFE INSURANCE": "SBILIFE.NS",
    "BPCL": "BPCL.NS",
    "IRCTC": "IRCTC.NS",
    "ZOMATO": "ZOMATO.NS",
    "PAYTM": "PAYTM.NS",
    "ONE 97 COMMUNICATIONS": "PAYTM.NS",
    "DMART": "DMART.NS",
    "AVENUE SUPERMARTS": "DMART.NS",
    "MTAR TECHNOLOGIES": "MTARTECH.NS",
    "BLACK BO": "BBOX.NS",
    "NIPPON INDIA ETF GOLD BEES": "GOLDBEES.NS",
    "GOLD BEES": "GOLDBEES.NS",
    "SILVERBEES": "SILVERBEES.NS",
}

# Static sector fallback used when yfinance does not return a sector.
SECTOR_FALLBACK: Dict[str, str] = {
    "RELIANCE.NS": "Energy",
    "TCS.NS": "IT",
    "INFY.NS": "IT",
    "WIPRO.NS": "IT",
    "TECHM.NS": "IT",
    "HCLTECH.NS": "IT",
    "HDFCBANK.NS": "Financials",
    "ICICIBANK.NS": "Financials",
    "SBIN.NS": "Financials",
    "AXISBANK.NS": "Financials",
    "KOTAKBANK.NS": "Financials",
    "INDUSINDBK.NS": "Financials",
    "BAJFINANCE.NS": "Financials",
    "BAJAJFINSV.NS": "Financials",
    "HDFCLIFE.NS": "Financials",
    "SBILIFE.NS": "Financials",
    "HINDUNILVR.NS": "FMCG",
    "ITC.NS": "FMCG",
    "NESTLEIND.NS": "FMCG",
    "BRITANNIA.NS": "FMCG",
    "TATACONSUM.NS": "FMCG",
    "DMART.NS": "Consumer Retail",
    "MARUTI.NS": "Auto",
    "TATAMOTORS.NS": "Auto",
    "M&M.NS": "Auto",
    "EICHERMOT.NS": "Auto",
    "HEROMOTOCO.NS": "Auto",
    "BAJAJ-AUTO.NS": "Auto",
    "SUNPHARMA.NS": "Pharma",
    "DRREDDY.NS": "Pharma",
    "CIPLA.NS": "Pharma",
    "DIVISLAB.NS": "Pharma",
    "APOLLOHOSP.NS": "Healthcare",
    "TATASTEEL.NS": "Metals",
    "JSWSTEEL.NS": "Metals",
    "COALINDIA.NS": "Metals",
    "ONGC.NS": "Energy",
    "BPCL.NS": "Energy",
    "NTPC.NS": "Power",
    "POWERGRID.NS": "Power",
    "BHARTIARTL.NS": "Telecom",
    "ASIANPAINT.NS": "Materials",
    "ULTRACEMCO.NS": "Cement",
    "GRASIM.NS": "Cement",
    "LT.NS": "Construction",
    "TITAN.NS": "Consumer Durables",
    "ADANIENT.NS": "Diversified",
    "ADANIPORTS.NS": "Infrastructure",
    "ZOMATO.NS": "Consumer Tech",
    "PAYTM.NS": "Fintech",
    "IRCTC.NS": "Travel",
    "SILVERBEES.NS": "Financials",
    "GOLDBEES.NS": "Commodities",
}


def _normalize_name(name: str) -> str:
    return " ".join(str(name).upper().replace(".", "").replace(",", "").split())


def map_to_ticker(instrument_name: str, explicit_symbol: Optional[str] = None) -> str:
    """Map a Groww instrument name (or explicit symbol) to a Yahoo Finance ticker."""
    if explicit_symbol and str(explicit_symbol).strip():
        sym = str(explicit_symbol).strip().upper()
        if sym.endswith(".NS") or sym.endswith(".BO"):
            return sym
        return f"{sym}.NS"

    norm = _normalize_name(instrument_name)
    if norm in NAME_TO_TICKER:
        return NAME_TO_TICKER[norm]

    # Heuristic: take first token-ish slug and append .NS as best effort.
    slug = norm.replace("&", "").replace("LIMITED", "").replace("LTD", "").strip()
    slug = slug.split(" ")[0] if slug else norm
    return f"{slug}.NS"


def parse_groww_csv(content: bytes) -> List[Dict]:
    """Parse a Groww holdings CSV export into a normalized list of holdings.

    Groww exports vary; we accept several possible column spellings and also
    a generic format. Returns dicts: ticker, company_name, quantity, avg_buy_price.
    """
    text = content.decode("utf-8-sig", errors="replace")

    # Groww files sometimes contain header/preamble rows. Find the data header.
    lines = text.splitlines()
    header_idx = 0
    for i, line in enumerate(lines):
        low = line.lower()
        if ("quantity" in low) and ("name" in low or "instrument" in low or "stock" in low or "symbol" in low):
            header_idx = i
            break

    cleaned = "\n".join(lines[header_idx:])
    df = pd.read_csv(io.StringIO(cleaned))
    df.columns = [str(c).strip() for c in df.columns]

    # Resolve flexible column names.
    def find_col(*candidates: str) -> Optional[str]:
        lowered = {c.lower(): c for c in df.columns}
        for cand in candidates:
            if cand.lower() in lowered:
                return lowered[cand.lower()]
        # partial match
        for c in df.columns:
            cl = c.lower()
            if any(cand.lower() in cl for cand in candidates):
                return c
        return None

    name_col = find_col("Instrument Name", "Stock Name", "Company Name", "Name", "Instrument")
    symbol_col = find_col("Symbol", "Trading Symbol", "ISIN Symbol")
    qty_col = find_col("Quantity", "Qty", "Shares", "Units")
    price_col = find_col("Average buy price", "Avg buy price", "Average Price", "Buy Price", "Avg. Price", "Buy Avg")
    date_col = find_col("Purchase Date", "Buy Date", "Date", "Transaction Date", "Holdings Date")

    if qty_col is None or (name_col is None and symbol_col is None):
        raise ValueError(
            "Could not detect required columns in CSV. Expected at least a "
            "name/symbol column and a 'Quantity' column."
        )

    holdings: List[Dict] = []
    for _, row in df.iterrows():
        try:
            raw_name = str(row[name_col]).strip() if name_col else ""
            raw_symbol = str(row[symbol_col]).strip() if symbol_col else ""
            if not raw_name and not raw_symbol:
                continue
            if raw_name.lower() in ("nan", "") and raw_symbol.lower() in ("nan", ""):
                continue

            qty = float(str(row[qty_col]).replace(",", "").strip())
            if qty <= 0:
                continue

            avg_price = 0.0
            if price_col is not None:
                try:
                    avg_price = float(str(row[price_col]).replace(",", "").replace("₹", "").strip())
                except (ValueError, TypeError):
                    avg_price = 0.0

            purchase_date = None
            if date_col is not None:
                try:
                    raw_date = str(row[date_col]).strip()
                    if raw_date and raw_date.lower() != "nan":
                        purchase_date = pd.to_datetime(raw_date).to_pydatetime()
                except Exception:
                    purchase_date = None

            ticker = map_to_ticker(raw_name, raw_symbol if raw_symbol.lower() != "nan" else None)
            company = raw_name if raw_name and raw_name.lower() != "nan" else raw_symbol

            holdings.append(
                {
                    "ticker": ticker,
                    "company_name": company,
                    "quantity": qty,
                    "avg_buy_price": avg_price,
                    "purchase_date": purchase_date,
                }
            )
        except (ValueError, TypeError, KeyError) as exc:
            logger.warning("Skipping malformed CSV row: %s", exc)
            continue

    if not holdings:
        raise ValueError("No valid holdings found in the uploaded CSV.")
    return holdings


def _sync_fetch_prices(tickers: List[str]) -> Dict[str, Dict[str, float]]:
    """Blocking yfinance price fetch. Runs inside a worker thread.
    Returns: Dict[ticker, {"price": price, "day_change_abs": day_change_abs, "day_change_pct": day_change_pct}]
    """
    prices: Dict[str, Dict[str, float]] = {}
    if not tickers:
        return prices
    try:
        data = yf.download(
            tickers=" ".join(tickers),
            period="2d",
            interval="1d",
            progress=False,
            group_by="ticker",
            threads=True,
            auto_adjust=True,
        )
    except Exception as exc:  # network / yfinance errors
        logger.error("yfinance download failed: %s", exc)
        data = None

    for t in tickers:
        price = 0.0
        day_change_abs = 0.0
        day_change_pct = 0.0
        try:
            if data is not None and not data.empty:
                if len(tickers) == 1:
                    series = data["Close"] if "Close" in data else None
                else:
                    series = data[t]["Close"] if t in data.columns.get_level_values(0) else None
                if series is not None:
                    series = series.dropna()
                    if len(series) > 0:
                        price = float(series.iloc[-1])
                        if len(series) > 1:
                            prev_close = float(series.iloc[-2])
                            day_change_abs = price - prev_close
                            day_change_pct = (day_change_abs / prev_close) * 100 if prev_close > 0 else 0.0
        except Exception:
            price = 0.0

        # Fallback: per-ticker fast_info & history if batch failed or lacked 2 days.
        if price <= 0 or day_change_abs == 0.0:
            try:
                tk = yf.Ticker(t)
                hist = tk.history(period="2d")
                if not hist.empty and "Close" in hist:
                    series = hist["Close"].dropna()
                    if len(series) > 0:
                        price = float(series.iloc[-1])
                        if len(series) > 1:
                            prev_close = float(series.iloc[-2])
                            day_change_abs = price - prev_close
                            day_change_pct = (day_change_abs / prev_close) * 100 if prev_close > 0 else 0.0
            except Exception:
                pass

        # If price still 0, try fast_info
        if price <= 0:
            try:
                tk = yf.Ticker(t)
                fi = getattr(tk, "fast_info", {})
                price = float(fi.get("last_price") or fi.get("lastPrice") or 0.0)
            except Exception:
                price = 0.0

        prices[t] = {
            "price": round(price, 2),
            "day_change_abs": round(day_change_abs, 2),
            "day_change_pct": round(day_change_pct, 2),
        }
    return prices


async def fetch_prices(tickers: List[str]) -> Dict[str, float]:
    """Async wrapper that fetches last traded prices without blocking the loop."""
    unique = sorted(set(tickers))
    return await asyncio.to_thread(_sync_fetch_prices, unique)


def _sync_fetch_sector(ticker: str) -> str:
    try:
        info = yf.Ticker(ticker).info
        sector = info.get("sector")
        if sector:
            return str(sector)
    except Exception:
        pass
    return SECTOR_FALLBACK.get(ticker, "Unknown")


async def fetch_sector(ticker: str) -> str:
    return await asyncio.to_thread(_sync_fetch_sector, ticker)


def calculate_metrics(quantity: float, avg_buy_price: float, current_price: float) -> Dict[str, float]:
    """Compute invested value, current value, and P&L for a single holding."""
    invested = round(quantity * avg_buy_price, 2)
    current = round(quantity * current_price, 2)
    pnl_abs = round(current - invested, 2)
    pnl_pct = round((pnl_abs / invested) * 100, 2) if invested > 0 else 0.0
    return {
        "invested_value": invested,
        "current_value": current,
        "pnl_absolute": pnl_abs,
        "pnl_percentage": pnl_pct,
    }


def _sync_portfolio_history(holdings_list: List[Dict]) -> List[Dict]:
    if not holdings_list:
        return []
    tickers = list(set(h["ticker"] for h in holdings_list))
    try:
        data = yf.download(
            tickers=" ".join(tickers),
            period="1mo",
            interval="1d",
            progress=False,
            auto_adjust=True
        )
    except Exception as exc:
        logger.error("Failed to download historical prices: %s", exc)
        data = pd.DataFrame()

    close_df = pd.DataFrame()
    if not data.empty:
        try:
            # Check if columns are MultiIndex or single index
            if isinstance(data.columns, pd.MultiIndex):
                close_df = pd.DataFrame(index=data.index)
                for t in tickers:
                    t_cols = [col for col in data.columns if t in col and any(p in str(col).lower() for p in ["close", "adj close"])]
                    if t_cols:
                        close_df[t] = data[t_cols[0]]
            else:
                if len(tickers) == 1:
                    if "Close" in data:
                        close_df = pd.DataFrame({tickers[0]: data["Close"]})
                else:
                    if "Close" in data:
                        close_df = data["Close"]
                    else:
                        close_df = pd.DataFrame(index=data.index)
                        for t in tickers:
                            if t in data.columns:
                                close_df[t] = data[t]
            close_df = close_df.ffill().bfill()
        except Exception as exc:
            logger.error("Error formatting historical prices: %s", exc)
            close_df = pd.DataFrame()

    # If yfinance returned absolutely no data, construct synthetic history
    if close_df.empty:
        logger.warning("No historical price data from yfinance. Constructing synthetic history.")
        dates = pd.date_range(end=pd.Timestamp.now(), periods=30, freq="D")
        close_df = pd.DataFrame(index=dates)
        for t in tickers:
            close_df[t] = None

    history = []
    for date, row in close_df.iterrows():
        daily_val = 0.0
        try:
            row_date = date.date() if hasattr(date, "date") else date
        except Exception:
            row_date = date
            
        for h in holdings_list:
            t = h["ticker"]
            qty = h["quantity"]
            purchase_date = h["purchase_date"]
            
            if purchase_date is not None:
                try:
                    p_date = purchase_date.date() if hasattr(purchase_date, "date") else purchase_date
                    if row_date < p_date:
                        continue
                except Exception:
                    pass

            price = 0.0
            if t in row and pd.notna(row[t]):
                price = float(row[t])
            
            if price <= 0:
                price = h.get("current_price") or 0.0
            if price <= 0:
                price = h.get("avg_buy_price") or 0.0
                
            daily_val += qty * price
            
        if daily_val > 0:
            history.append({
                "date": date.strftime("%Y-%m-%d") if hasattr(date, "strftime") else str(date),
                "value": round(daily_val, 2)
            })

    return history


async def get_portfolio_history_data(holdings: List[Holding]) -> List[Dict]:
    """Calculate the portfolio historical net asset value for the last month."""
    holdings_list = []
    for h in holdings:
        holdings_list.append({
            "ticker": h.ticker,
            "quantity": h.quantity,
            "avg_buy_price": h.avg_buy_price,
            "current_price": h.current_price,
            "purchase_date": h.purchase_date
        })
    return await asyncio.to_thread(_sync_portfolio_history, holdings_list)
