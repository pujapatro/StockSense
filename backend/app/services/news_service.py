"""Market news service: free RSS feeds, with optional NewsAPI key support."""
from __future__ import annotations

import asyncio
import logging
from typing import List

import feedparser

from ..config import settings

logger = logging.getLogger("stocksense.news")

RSS_FEEDS = [
    ("Economic Times Markets", "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms"),
    ("Moneycontrol Markets", "https://www.moneycontrol.com/rss/marketreports.xml"),
    ("Business Standard Markets", "https://www.business-standard.com/rss/markets-106.rss"),
    ("LiveMint Markets", "https://www.livemint.com/rss/markets"),
]


def _clean(text: str, limit: int = 240) -> str:
    import re

    text = re.sub(r"<[^>]+>", "", text or "")
    text = text.replace("&nbsp;", " ").strip()
    return (text[:limit] + "…") if len(text) > limit else text


def _sync_fetch_rss(limit: int) -> List[dict]:
    items: List[dict] = []
    for source, url in RSS_FEEDS:
        try:
            parsed = feedparser.parse(url)
            for entry in parsed.entries[:8]:
                items.append(
                    {
                        "title": _clean(getattr(entry, "title", "Untitled"), 200),
                        "link": getattr(entry, "link", ""),
                        "source": source,
                        "published": getattr(entry, "published", None),
                        "summary": _clean(getattr(entry, "summary", "")),
                    }
                )
        except Exception as exc:
            logger.warning("RSS fetch failed for %s: %s", source, exc)
            continue
    return items[:limit]


def _sync_fetch_newsapi(limit: int) -> List[dict]:
    import urllib.request
    import json

    url = (
        "https://newsapi.org/v2/top-headlines?country=in&category=business&pageSize="
        f"{limit}&apiKey={settings.NEWSAPI_KEY}"
    )
    try:
        with urllib.request.urlopen(url, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        return [
            {
                "title": a.get("title", ""),
                "link": a.get("url", ""),
                "source": (a.get("source") or {}).get("name", "NewsAPI"),
                "published": a.get("publishedAt"),
                "summary": _clean(a.get("description", "")),
            }
            for a in data.get("articles", [])
        ]
    except Exception as exc:
        logger.warning("NewsAPI fetch failed, falling back to RSS: %s", exc)
        return []


async def get_market_news(limit: int = 20) -> List[dict]:
    """Return market news. Uses NewsAPI if a key is set, else free RSS feeds."""
    if settings.NEWSAPI_KEY:
        items = await asyncio.to_thread(_sync_fetch_newsapi, limit)
        if items:
            return items
    return await asyncio.to_thread(_sync_fetch_rss, limit)
