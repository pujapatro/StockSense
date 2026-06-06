export interface Holding {
  id: number;
  ticker: string;
  company_name: string;
  quantity: number;
  avg_buy_price: number;
  current_price: number;
  sector: string;
  invested_value: number;
  current_value: number;
  pnl_absolute: number;
  pnl_percentage: number;
  day_change_abs?: number;
  day_change_pct?: number;
  purchase_date?: string | null;
}

export interface PortfolioSummary {
  total_invested: number;
  total_current: number;
  total_pnl: number;
  total_pnl_percentage: number;
  holdings_count: number;
  day_change: number;
  day_change_abs: number;
  day_change_pct: number;
}

export interface HealthScore {
  score: number;
  rating: string;
  factors: Record<string, number>;
  notes: string[];
}

export interface DashboardResponse {
  summary: PortfolioSummary;
  holdings: Holding[];
  sector_allocation: Record<string, number>;
  health_score: HealthScore;
}

export interface TaxLot {
  ticker: string;
  company_name: string;
  quantity: number;
  pnl_absolute: number;
  pnl_percentage: number;
  potential_saving: number;
  gain_type: string;
}

export interface TaxHarvestResponse {
  total_unrealized_loss: number;
  estimated_tax_saving: number;
  candidates: TaxLot[];
  disclaimer: string;
}

export interface QuantResponse {
  portfolio_beta: number;
  benchmark: string;
  betas: Record<string, number>;
  correlation_matrix: Record<string, Record<string, number>>;
  tickers: string[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface WatchlistSignal {
  id: number;
  ticker: string;
  target_price: number;
  current_price: number;
  ma_50: number;
  signal: string;
  rationale: string;
  target_low?: number | null;
  target_high?: number | null;
  target_mean?: number | null;
}

export interface NewsItem {
  title: string;
  link: string;
  source: string;
  published: string | null;
  summary: string;
}

export interface AlertOut {
  id: number;
  ticker: string;
  message: string;
  triggered_at: string;
  is_read: boolean;
}

export interface HistoryDataPoint {
  date: string;
  value: number;
}
