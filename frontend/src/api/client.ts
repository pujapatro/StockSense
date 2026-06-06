import axios from "axios";
import type {
  DashboardResponse,
  TaxHarvestResponse,
  QuantResponse,
  WatchlistSignal,
  NewsItem,
  AlertOut,
  HistoryDataPoint,
} from "../types";

const baseURL = import.meta.env.VITE_API_BASE || "/api";

const http = axios.create({
  baseURL,
  headers: { "Content-Type": "application/json" },
  timeout: 60000,
});

export const setAuthToken = (token: string | null) => {
  if (token) {
    http.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  } else {
    delete http.defaults.headers.common["Authorization"];
  }
};

export const api = {
  async register(email: string, password: string): Promise<{ token: string; email: string }> {
    const { data } = await http.post("/auth/register", { email, password });
    return data;
  },

  async login(email: string, password: string): Promise<{ token: string; email: string }> {
    const { data } = await http.post("/auth/login", { email, password });
    return data;
  },

  async getAlerts(): Promise<AlertOut[]> {
    const { data } = await http.get<AlertOut[]>("/alerts");
    return data;
  },

  async dismissAlert(id: number): Promise<void> {
    await http.post(`/alerts/${id}/read`);
  },

  async importPortfolio(file: File): Promise<DashboardResponse> {
    const form = new FormData();
    form.append("file", file);
    await http.post("/portfolio/import", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return api.getDashboard();
  },

  async getDashboard(): Promise<DashboardResponse> {
    const { data } = await http.get<DashboardResponse>("/dashboard");
    return data;
  },

  async refreshPrices(): Promise<{ updated: number }> {
    const { data } = await http.post("/portfolio/refresh");
    return data;
  },

  async getTaxHarvesting(): Promise<TaxHarvestResponse> {
    const { data } = await http.get<TaxHarvestResponse>("/analytics/tax-harvesting");
    return data;
  },

  async getQuant(): Promise<QuantResponse> {
    const { data } = await http.get<QuantResponse>("/analytics/quant");
    return data;
  },

  async chat(query: string, history: { role: string; content: string }[] = []): Promise<{ answer: string; grounded: boolean }> {
    const { data } = await http.post("/ai/chat", { query, history });
    return data;
  },

  async getWatchlist(): Promise<WatchlistSignal[]> {
    const { data } = await http.get<WatchlistSignal[]>("/watchlist");
    return data;
  },

  async addWatchlist(ticker: string, target_price: number): Promise<WatchlistSignal> {
    const { data } = await http.post<WatchlistSignal>("/watchlist", { ticker, target_price });
    return data;
  },

  async removeWatchlist(id: number): Promise<void> {
    await http.delete(`/watchlist/${id}`);
  },

  async getNews(): Promise<NewsItem[]> {
    const { data } = await http.get<NewsItem[]>("/news");
    return data;
  },

  async getPortfolioHistory(): Promise<HistoryDataPoint[]> {
    const { data } = await http.get<HistoryDataPoint[]>("/portfolio/history");
    return data;
  },

  async getHoldingSignal(ticker: string): Promise<WatchlistSignal> {
    const { data } = await http.get<WatchlistSignal>(`/holdings/${encodeURIComponent(ticker)}/signal`);
    return data;
  },
};

export default http;
