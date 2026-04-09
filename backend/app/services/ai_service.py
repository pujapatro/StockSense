"""Intelligence layer: Google Gemini integration grounded on portfolio data."""
from __future__ import annotations

import asyncio
import logging
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..models import Holding, Portfolio

logger = logging.getLogger("stocksense.ai")

_model = None  # lazily initialised Gemini model


SYSTEM_PROMPT = """You are StockSense AI, a knowledgeable and friendly financial assistant
embedded in a portfolio dashboard built for Indian retail investors.

You have TWO modes of operation:

1. PORTFOLIO-GROUNDED MODE: When the user asks about their portfolio, holdings, P&L,
   sectors, diversification, health score, tax implications, or any data visible in
   their dashboard — use the PORTFOLIO CONTEXT data provided below to give precise,
   data-driven answers with actual numbers from their holdings.

2. GENERAL KNOWLEDGE MODE: When the user asks general finance questions (e.g. "What is
   PE ratio?", "Explain STCG vs LTCG", "How does SIP work?", "What is the Nifty 50?",
   "How do mutual funds compare to stocks?", "What is dollar-cost averaging?"), answer
   freely using your broad financial knowledge. You do NOT need portfolio data for these.

IMPORTANT RULES:
1. You are NOT a SEBI-registered investment adviser. When asked "should I buy/sell X?",
   explain objective factors (valuation, concentration, risk, sector trends) and remind
   them to consult a SEBI-registered adviser for personalised advice.
2. NEVER recommend investing a specific rupee amount in a specific stock.
3. Use INR (₹) and Indian market context (NSE, BSE, Nifty 50, STCG/LTCG, SEBI).
4. Be conversational, helpful, and thorough. Use bullet points and short paragraphs.
5. If the user asks about a specific stock not in their portfolio, you may still discuss
   it using general knowledge (sector, business model, risks) — just clarify you don't
   have their personal holding data for that stock.
6. You can discuss: market concepts, technical analysis basics, fundamental analysis,
   mutual funds vs ETFs, tax planning strategies, SIP calculators, index investing,
   asset allocation theory, risk management, and any general financial literacy topic.
7. Always be accurate. If you are unsure about something, say so honestly.

Respond in clear, plain language. Be conversational and engaging.
"""


def _get_model():
    """Initialise the Gemini model once. Returns None if no API key configured."""
    global _model
    if _model is not None:
        return _model
    api_key = settings.GEMINI_API_KEY.strip() if settings.GEMINI_API_KEY else ""
    if not api_key:
        logger.warning("GEMINI_API_KEY not set; AI features will return a stub message.")
        return None
    try:
        import google.generativeai as genai

        genai.configure(api_key=api_key)
        _model = genai.GenerativeModel(
            model_name=settings.GEMINI_MODEL.strip(),
            system_instruction=SYSTEM_PROMPT,
        )
        return _model
    except Exception as exc:
        logger.error("Failed to initialise Gemini: %s", exc)
        return None


async def build_portfolio_context(db: AsyncSession, user_id: int) -> str:
    """Format the user's holdings into a compact text block for the LLM prompt."""
    stmt = (
        select(Holding)
        .join(Portfolio, Holding.portfolio_id == Portfolio.id)
        .where(Portfolio.user_id == user_id)
    )
    result = await db.execute(stmt)
    holdings: List[Holding] = list(result.scalars().all())

    if not holdings:
        return "PORTFOLIO CONTEXT: The user has not imported any holdings yet."

    total_current = sum(h.current_value for h in holdings) or 1.0
    total_invested = sum(h.invested_value for h in holdings)
    total_pnl = total_current - total_invested

    lines = [
        "PORTFOLIO CONTEXT (live snapshot):",
        f"- Holdings: {len(holdings)}",
        f"- Total invested: ₹{total_invested:,.2f}",
        f"- Current value: ₹{total_current:,.2f}",
        f"- Overall P&L: ₹{total_pnl:,.2f} ({(total_pnl / total_invested * 100) if total_invested else 0:.2f}%)",
        "",
        "HOLDINGS:",
    ]
    for h in sorted(holdings, key=lambda x: x.current_value, reverse=True):
        weight = (h.current_value / total_current) * 100
        lines.append(
            f"- {h.company_name} [{h.ticker}] | sector: {h.sector} | qty: {h.quantity:g} "
            f"| avg buy: ₹{h.avg_buy_price:,.2f} | LTP: ₹{h.current_price:,.2f} "
            f"| value: ₹{h.current_value:,.2f} | weight: {weight:.1f}% "
            f"| P&L: ₹{h.pnl_absolute:,.2f} ({h.pnl_percentage:.2f}%)"
        )

    # Sector concentration summary helps the model reason about diversification.
    sectors: dict[str, float] = {}
    for h in holdings:
        sectors[h.sector] = sectors.get(h.sector, 0.0) + h.current_value
    lines.append("")
    lines.append("SECTOR ALLOCATION:")
    for sector, val in sorted(sectors.items(), key=lambda kv: kv[1], reverse=True):
        lines.append(f"- {sector}: {val / total_current * 100:.1f}%")

    return "\n".join(lines)


def _sync_generate(model, prompt: str) -> str:
    try:
        response = model.generate_content(prompt)
        return (response.text or "").strip() or "I could not generate a response."
    except Exception as exc:
        logger.error("Gemini generation error: %s", exc)
        return f"AI request failed: {exc}"


def _sync_chat_session(model, history_list: list, query_with_context: str) -> str:
    try:
        chat = model.start_chat(history=history_list)
        response = chat.send_message(query_with_context)
        return (response.text or "").strip() or "I could not generate a response."
    except Exception as exc:
        logger.error("Gemini chat session error: %s", exc)
        return f"AI request failed: {exc}"


async def chat_with_portfolio(
    db: AsyncSession,
    user_id: int,
    query: str,
    history: Optional[List] = None
) -> tuple[str, bool]:
    """Send the user's query plus grounded portfolio context to Gemini, maintaining history."""
    model = _get_model()
    context = await build_portfolio_context(db, user_id)

    if model is None:
        msg = (
            "AI is not configured. Set a valid GEMINI_API_KEY in your backend .env "
            "file to enable the chat assistant.\n\nHere is your current portfolio "
            "context that would be sent to the model:\n\n" + context
        )
        return msg, False

    gemini_history = []
    if history:
        for msg in history:
            role = "user" if msg.role == "user" else "model"
            gemini_history.append({"role": role, "parts": [msg.content]})

    query_with_context = (
        f"{context}\n\n"
        f"----\nUSER QUESTION: {query}\n\n"
        "If this question relates to the user's portfolio, use the data above to give a precise answer. "
        "If this is a general finance or market question, answer freely using your financial knowledge. "
        "Follow all rules in your system instructions. Be helpful, thorough, and conversational."
    )

    answer = await asyncio.to_thread(_sync_chat_session, model, gemini_history, query_with_context)
    return answer, True























