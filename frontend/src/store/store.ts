import { create } from "zustand";
import type {
  Holding,
  PortfolioSummary,
  HealthScore,
  ChatMessage,
  WatchlistSignal,
  AlertOut,
  HistoryDataPoint,
} from "../types";
import { api, setAuthToken } from "../api/client";

interface StoreState {
  holdings: Holding[];
  summary: PortfolioSummary | null;
  sectorAllocation: Record<string, number>;
  healthScore: HealthScore | null;
  watchlist: WatchlistSignal[];
  chatHistory: ChatMessage[];
  loading: boolean;
  error: string | null;

  // Theme State
  theme: "dark" | "light";
  toggleTheme: () => void;
  initializeTheme: () => void;

  // Auth State
  token: string | null;
  userEmail: string | null;
  isAuthenticated: boolean;

  // Alerts State
  alerts: AlertOut[];

  // History State
  portfolioHistory: HistoryDataPoint[];
  loadPortfolioHistory: () => Promise<void>;

  loadDashboard: () => Promise<void>;
  importFile: (file: File) => Promise<void>;
  refreshPrices: () => Promise<void>;
  loadWatchlist: () => Promise<void>;
  addWatchlist: (ticker: string, target: number) => Promise<void>;
  removeWatchlist: (id: number) => Promise<void>;
  sendChat: (query: string) => Promise<void>;
  setError: (msg: string | null) => void;

  // Auth Actions
  login: (email: string, pass: string) => Promise<void>;
  register: (email: string, pass: string) => Promise<void>;
  logout: () => void;
  initializeAuth: () => void;

  // Alerts Actions
  loadAlerts: () => Promise<void>;
  dismissAlert: (id: number) => Promise<void>;
}

export const useStore = create<StoreState>((set, get) => ({
  holdings: [],
  summary: null,
  sectorAllocation: {},
  healthScore: null,
  watchlist: [],
  chatHistory: [],
  portfolioHistory: [],
  loading: false,
  error: null,

  // Theme State
  theme: "dark",

  initializeTheme: () => {
    const saved = (localStorage.getItem("stocksense_theme") as "dark" | "light") || "dark";
    set({ theme: saved });
    const root = window.document.documentElement;
    if (saved === "dark") {
      root.classList.add("dark");
      root.classList.remove("light");
    } else {
      root.classList.add("light");
      root.classList.remove("dark");
    }
  },

  toggleTheme: () => {
    const next = get().theme === "dark" ? "light" : "dark";
    localStorage.setItem("stocksense_theme", next);
    set({ theme: next });
    const root = window.document.documentElement;
    if (next === "dark") {
      root.classList.add("dark");
      root.classList.remove("light");
    } else {
      root.classList.add("light");
      root.classList.remove("dark");
    }
  },

  // Auth State
  token: null,
  userEmail: null,
  isAuthenticated: false,

  // Alerts State
  alerts: [],

  setError: (msg) => set({ error: msg }),

  initializeAuth: () => {
    const savedToken = localStorage.getItem("stocksense_token");
    const savedEmail = localStorage.getItem("stocksense_email");
    if (savedToken && savedEmail) {
      setAuthToken(savedToken);
      set({
        token: savedToken,
        userEmail: savedEmail,
        isAuthenticated: true,
      });
    }
  },

  login: async (email, password) => {
    set({ loading: true, error: null });
    try {
      const data = await api.login(email, password);
      localStorage.setItem("stocksense_token", data.token);
      localStorage.setItem("stocksense_email", data.email);
      setAuthToken(data.token);
      set({
        token: data.token,
        userEmail: data.email,
        isAuthenticated: true,
      });
    } catch (e: any) {
      const detail = e?.response?.data?.detail;
      const errorMsg = typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail.map((d: any) => d.msg).join(", ")
          : "Invalid email or password.";
      set({ error: errorMsg });
      throw e;
    } finally {
      set({ loading: false });
    }
  },

  register: async (email, password) => {
    set({ loading: true, error: null });
    try {
      const data = await api.register(email, password);
      localStorage.setItem("stocksense_token", data.token);
      localStorage.setItem("stocksense_email", data.email);
      setAuthToken(data.token);
      set({
        token: data.token,
        userEmail: data.email,
        isAuthenticated: true,
      });
    } catch (e: any) {
      const detail = e?.response?.data?.detail;
      const errorMsg = typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail.map((d: any) => d.msg).join(", ")
          : "Registration failed.";
      set({ error: errorMsg });
      throw e;
    } finally {
      set({ loading: false });
    }
  },

  logout: () => {
    localStorage.removeItem("stocksense_token");
    localStorage.removeItem("stocksense_email");
    setAuthToken(null);
    set({
      token: null,
      userEmail: null,
      isAuthenticated: false,
      holdings: [],
      summary: null,
      sectorAllocation: {},
      healthScore: null,
      watchlist: [],
      chatHistory: [],
      alerts: [],
    });
  },

  loadAlerts: async () => {
    try {
      const data = await api.getAlerts();
      set({ alerts: data });
    } catch (e: any) {
      console.error("Failed to load alerts:", e);
    }
  },

  dismissAlert: async (id) => {
    try {
      await api.dismissAlert(id);
      set({ alerts: get().alerts.filter((a) => a.id !== id) });
    } catch (e: any) {
      console.error("Failed to dismiss alert:", e);
    }
  },

  loadDashboard: async () => {
    set({ loading: true, error: null });
    try {
      const data = await api.getDashboard();
      set({
        holdings: data.holdings,
        summary: data.summary,
        sectorAllocation: data.sector_allocation,
        healthScore: data.health_score,
      });
      await get().loadPortfolioHistory();
    } catch (e: any) {
      set({ error: e?.response?.data?.detail || "Failed to load dashboard." });
    } finally {
      set({ loading: false });
    }
  },

  loadPortfolioHistory: async () => {
    try {
      const data = await api.getPortfolioHistory();
      set({ portfolioHistory: data });
    } catch (e: any) {
      console.error("Failed to load portfolio history:", e);
    }
  },

  importFile: async (file) => {
    set({ loading: true, error: null });
    try {
      const data = await api.importPortfolio(file);
      set({
        holdings: data.holdings,
        summary: data.summary,
        sectorAllocation: data.sector_allocation,
        healthScore: data.health_score,
      });
      await get().loadPortfolioHistory();
    } catch (e: any) {
      set({ error: e?.response?.data?.detail || "Import failed. Check the CSV format." });
    } finally {
      set({ loading: false });
    }
  },

  refreshPrices: async () => {
    set({ loading: true, error: null });
    try {
      await api.refreshPrices();
      await get().loadDashboard();
    } catch (e: any) {
      set({ error: e?.response?.data?.detail || "Refresh failed." });
    } finally {
      set({ loading: false });
    }
  },

  loadWatchlist: async () => {
    try {
      const data = await api.getWatchlist();
      set({ watchlist: data });
    } catch (e: any) {
      set({ error: e?.response?.data?.detail || "Failed to load watchlist." });
    }
  },

  addWatchlist: async (ticker, target) => {
    try {
      const item = await api.addWatchlist(ticker, target);
      set({ watchlist: [...get().watchlist, item] });
    } catch (e: any) {
      set({ error: e?.response?.data?.detail || "Failed to add to watchlist." });
    }
  },

  removeWatchlist: async (id) => {
    try {
      await api.removeWatchlist(id);
      set({ watchlist: get().watchlist.filter((w) => w.id !== id) });
    } catch (e: any) {
      set({ error: e?.response?.data?.detail || "Failed to remove item." });
    }
  },

  sendChat: async (query) => {
    const history = get().chatHistory;
    const cleanHistory = history
      .filter((msg) => !msg.content.includes("AI request failed") && !msg.content.includes("AI is not configured"))
      .map((msg) => ({ role: msg.role, content: msg.content }));

    set({ chatHistory: [...history, { role: "user", content: query }], loading: true });
    try {
      const { answer } = await api.chat(query, cleanHistory);
      set({
        chatHistory: [...get().chatHistory, { role: "assistant", content: answer }],
      });
    } catch (e: any) {
      const msg = e?.response?.data?.detail || "AI request failed.";
      set({ chatHistory: [...get().chatHistory, { role: "assistant", content: msg }] });
    } finally {
      set({ loading: false });
    }
  },
}));
