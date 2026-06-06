"""Pydantic v2 schemas for request/response validation."""
from datetime import datetime
from typing import Dict, List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field


# ---------- User ----------
class UserBase(BaseModel):
    email: EmailStr


class UserCreate(UserBase):
    password: str


class UserLogin(UserBase):
    password: str


class UserOut(UserBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime


# ---------- Holding ----------
class HoldingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    ticker: str
    company_name: str
    quantity: float
    avg_buy_price: float
    current_price: float
    sector: str
    invested_value: float
    current_value: float
    pnl_absolute: float
    pnl_percentage: float
    day_change_abs: float = 0.0
    day_change_pct: float = 0.0
    purchase_date: Optional[datetime] = None


# ---------- Portfolio ----------
class PortfolioSummary(BaseModel):
    total_invested: float
    total_current: float
    total_pnl: float
    total_pnl_percentage: float
    holdings_count: int
    day_change: float = 0.0
    day_change_abs: float = 0.0
    day_change_pct: float = 0.0


# ---------- Auth & Alerts ----------
class AuthResponse(BaseModel):
    token: str
    email: str


class AlertOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    ticker: str
    message: str
    triggered_at: datetime
    is_read: bool


class DashboardResponse(BaseModel):
    summary: PortfolioSummary
    holdings: List[HoldingOut]
    sector_allocation: Dict[str, float]
    health_score: "HealthScore"


class ImportResponse(BaseModel):
    message: str
    imported: int
    skipped: int
    holdings: List[HoldingOut]


# ---------- Analytics ----------
class HealthScore(BaseModel):
    score: float
    rating: str
    factors: Dict[str, float]
    notes: List[str]


class TaxLot(BaseModel):
    ticker: str
    company_name: str
    quantity: float
    pnl_absolute: float
    pnl_percentage: float
    potential_saving: float
    gain_type: str  # STCG / LTCG / N/A


class TaxHarvestResponse(BaseModel):
    total_unrealized_loss: float
    estimated_tax_saving: float
    candidates: List[TaxLot]
    disclaimer: str


class QuantResponse(BaseModel):
    portfolio_beta: float
    benchmark: str
    betas: Dict[str, float]
    correlation_matrix: Dict[str, Dict[str, float]]
    tickers: List[str]


# ---------- AI Chat ----------
class ChatMessageSchema(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)
    history: List[ChatMessageSchema] = []


class ChatResponse(BaseModel):
    answer: str
    grounded: bool


# ---------- Watchlist ----------
class WatchlistCreate(BaseModel):
    ticker: str
    target_price: float = 0.0


class WatchlistItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    ticker: str
    target_price: float


class WatchlistSignal(BaseModel):
    id: int
    ticker: str
    target_price: float
    current_price: float
    ma_50: float
    signal: str
    rationale: str
    target_low: Optional[float] = None
    target_high: Optional[float] = None
    target_mean: Optional[float] = None


# ---------- News ----------
class NewsItem(BaseModel):
    title: str
    link: str
    source: str
    published: Optional[str] = None
    summary: str = ""


# Resolve forward reference for nested model.
DashboardResponse.model_rebuild()
