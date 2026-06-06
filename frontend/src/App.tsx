import { useEffect, useState } from "react";
import Sidebar from "./components/Sidebar";
import Dashboard from "./components/Dashboard";
import AnalyticsView from "./components/AnalyticsView";
import AIChat from "./components/AIChat";
import Watchlist from "./components/Watchlist";
import NewsFeed from "./components/NewsFeed";
import http from "./api/client";
import { useStore } from "./store/store";

function AuthScreen() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const loginAction = useStore((state) => state.login);
  const registerAction = useStore((state) => state.register);
  const loading = useStore((state) => state.loading);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!email || !password) {
      setFormError("Please fill in all fields.");
      return;
    }
    try {
      if (isLogin) {
        await loginAction(email, password);
      } else {
        await registerAction(email, password);
      }
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      if (typeof detail === "string") {
        setFormError(detail);
      } else if (Array.isArray(detail)) {
        setFormError(detail.map((d: any) => d.msg).join(", "));
      } else {
        setFormError("Authentication failed. Please check your credentials.");
      }
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-nordic-bg font-sans p-4 select-none">
      <div className="w-full max-w-md bg-nordic-panel border border-nordic-border rounded-2xl p-8 shadow-2xl relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />
        
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-[#dfc39a] to-[#f8e8d0] flex items-center justify-center shadow-lg shadow-[#dfc39a]/10 mb-4">
            <span className="text-[#07080a] text-xl font-bold">◈</span>
          </div>
          <div className="text-2xl font-bold text-nordic-primary tracking-tight mb-1">STOCKSENSE</div>
          <div className="text-[10px] text-gray-500 uppercase tracking-widest font-mono">Portfolio Intelligence Terminal</div>
        </div>

        {formError && (
          <div className="bg-nordic-red-bg border border-nordic-red/20 text-nordic-red text-xs p-3.5 rounded-xl mb-6 font-mono leading-relaxed">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-[10px] uppercase text-gray-400 mb-2 tracking-wider font-mono">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-nordic-bg border border-nordic-border focus:border-nordic-accent/50 text-nordic-primary text-sm px-4 py-3 rounded-xl outline-none transition-all font-mono"
              placeholder="operator@stocksense.com"
              required
            />
          </div>

          <div>
            <label className="block text-[10px] uppercase text-gray-400 mb-2 tracking-wider font-mono">Security Key / Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-nordic-bg border border-nordic-border focus:border-nordic-accent/50 text-nordic-primary text-sm px-4 py-3 rounded-xl outline-none transition-all font-mono"
              placeholder="••••••••••••"
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-nordic-accent text-[#07080a] hover:bg-[#ebd5b9] disabled:bg-gray-800 disabled:text-gray-500 text-xs uppercase tracking-wider font-bold py-3.5 rounded-xl transition-all duration-200 cursor-pointer shadow-lg shadow-nordic-accent/5 hover:shadow-nordic-accent/10"
          >
            {loading ? "Decrypting..." : isLogin ? "Access Terminal" : "Register Access"}
          </button>
        </form>

        <div className="mt-8 text-center text-xs">
          <span className="text-gray-500 font-mono text-[11px]">
            {isLogin ? "FIRST TIME OPERATOR?" : "ALREADY REGISTERED?"}
          </span>{" "}
          <button
            onClick={() => {
              setIsLogin(!isLogin);
              setFormError(null);
            }}
            className="text-nordic-accent hover:underline focus:outline-none ml-1 uppercase font-bold text-[10px] tracking-wider"
          >
            {isLogin ? "Register Access" : "Sign In"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [view, setView] = useState("dashboard");
  const [aiConfigured, setAiConfigured] = useState(false);
  const [online, setOnline] = useState<boolean | null>(null);

  const isAuthenticated = useStore((state) => state.isAuthenticated);
  const initializeAuth = useStore((state) => state.initializeAuth);
  const theme = useStore((state) => state.theme);
  const toggleTheme = useStore((state) => state.toggleTheme);
  const initializeTheme = useStore((state) => state.initializeTheme);
  const alerts = useStore((state) => state.alerts);
  const loadAlerts = useStore((state) => state.loadAlerts);
  const dismissAlert = useStore((state) => state.dismissAlert);

  const [showAlertsDropdown, setShowAlertsDropdown] = useState(false);
  const [toastAlert, setToastAlert] = useState<string | null>(null);
  const [prevAlertCount, setPrevAlertCount] = useState(0);

  useEffect(() => {
    initializeAuth();
    initializeTheme();
  }, []);

  useEffect(() => {
    http
      .get("/health")
      .then((res) => {
        setAiConfigured(Boolean(res.data?.ai_configured));
        setOnline(true);
      })
      .catch(() => setOnline(false));
  }, []);

  // Poll alerts
  useEffect(() => {
    if (!isAuthenticated) return;
    loadAlerts();
    const interval = setInterval(() => {
      loadAlerts();
    }, 15000); // Check every 15s for alerts
    return () => clearInterval(interval);
  }, [isAuthenticated]);

  // Show Toast when a new alert is received
  useEffect(() => {
    if (alerts.length > prevAlertCount) {
      const latest = alerts[0]; // ordered by triggered_at desc
      if (latest) {
        setToastAlert(latest.message);
        const timer = setTimeout(() => {
          setToastAlert(null);
        }, 5000);
        return () => clearTimeout(timer);
      }
    }
    setPrevAlertCount(alerts.length);
  }, [alerts, prevAlertCount]);

  if (!isAuthenticated) {
    return <AuthScreen />;
  }

  const render = () => {
    switch (view) {
      case "analytics":
        return <AnalyticsView />;
      case "ai":
        return <AIChat />;
      case "watchlist":
        return <Watchlist />;
      case "news":
        return <NewsFeed />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <div className="flex h-screen bg-nordic-bg text-nordic-primary font-sans selection:bg-nordic-accent/20">
      <Sidebar active={view} onNavigate={setView} aiConfigured={aiConfigured} />
      <main className="flex-1 overflow-y-auto flex flex-col">
        {/* Sleek Minimal Status Bar */}
        <div className="border-b border-nordic-border px-8 py-3.5 flex items-center justify-between sticky top-0 bg-nordic-bg/80 backdrop-blur-md z-30">
          <div className="flex items-center gap-3 text-[10px] font-mono tracking-wider uppercase">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                online === false
                  ? "bg-nordic-red animate-pulse"
                  : online === true
                  ? "bg-nordic-green"
                  : "bg-gray-600"
              }`}
            />
            <span className="text-gray-400">
              {online === false
                ? "Backend Offline"
                : online === true
                ? "API Active"
                : "Connecting…"}
            </span>
          </div>

          <div className="flex items-center gap-4">
            {/* Theme Toggle Button */}
            <button
              onClick={toggleTheme}
              className="p-1.5 text-nordic-secondary hover:text-nordic-accent focus:outline-none transition-colors cursor-pointer"
              title="Toggle Theme"
            >
              {theme === "dark" ? (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m12.728 0l-.707-.707M6.343 6.343l-.707-.707M12 7a5 5 0 100 10 5 5 0 000-10z"
                  />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                  />
                </svg>
              )}
            </button>

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setShowAlertsDropdown(!showAlertsDropdown)}
                className="relative p-1 text-nordic-secondary hover:text-nordic-accent focus:outline-none transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                  />
                </svg>
                {alerts.length > 0 && (
                  <span className="absolute top-0 right-0 w-2 h-2 bg-nordic-red rounded-full animate-pulse" />
                )}
              </button>

              {showAlertsDropdown && (
                <div className="absolute right-0 mt-3 w-80 bg-nordic-panel border border-nordic-border rounded-xl shadow-2xl z-50 py-2 text-xs font-mono">
                  <div className="px-4 py-2.5 border-b border-nordic-border font-bold text-nordic-accent uppercase flex justify-between items-center tracking-wider text-[10px]">
                    <span>ALERTS ({alerts.length})</span>
                    <button
                      onClick={() => setShowAlertsDropdown(false)}
                      className="text-nordic-tertiary hover:text-nordic-primary cursor-pointer"
                    >
                      [x]
                    </button>
                  </div>
                  <div className="max-h-60 overflow-y-auto">
                    {alerts.length === 0 ? (
                      <div className="px-4 py-6 text-nordic-tertiary text-center">No alerts triggered.</div>
                    ) : (
                      alerts.map((a) => (
                        <div key={a.id} className="px-4 py-3 border-b border-nordic-border/50 hover:bg-nordic-primary/[0.02] flex justify-between gap-3 items-start">
                          <div className="flex-1">
                            <span className="text-nordic-accent font-bold mr-1">{a.ticker}</span>
                            <span className="text-nordic-secondary leading-normal">{a.message}</span>
                            <div className="text-[9px] text-nordic-tertiary mt-1 font-mono">
                              {new Date(a.triggered_at).toLocaleTimeString()}
                            </div>
                          </div>
                          <button
                            onClick={() => dismissAlert(a.id)}
                            className="text-nordic-red hover:text-red-400 p-0.5 font-bold cursor-pointer text-sm"
                            title="Dismiss Alert"
                          >
                            ×
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="text-[10px] font-mono text-nordic-tertiary uppercase tracking-wider">
              AI Context:{" "}
              <span className={aiConfigured ? "text-nordic-green" : "text-nordic-tertiary"}>
                {aiConfigured ? "Gemini Ready" : "Off"}
              </span>
            </div>
          </div>
        </div>
        
        {/* Content Area */}
        <div className="flex-grow p-8 max-w-7xl w-full mx-auto">{render()}</div>
      </main>

      {/* Unique Sleek Toast Notification */}
      {toastAlert && (
        <div className="fixed bottom-6 right-6 bg-nordic-panel border border-nordic-border border-l-2 border-l-nordic-accent text-nordic-primary text-xs p-4 rounded-xl shadow-2xl z-50 font-sans max-w-sm animate-in fade-in slide-in-from-bottom-5 duration-300">
          <div className="flex items-center gap-2 font-bold text-nordic-accent mb-1 uppercase tracking-wider text-[10px] font-mono">
            <span>🔔 TARGET NOTIFICATION</span>
          </div>
          <div className="text-nordic-secondary text-xs leading-relaxed">{toastAlert}</div>
        </div>
      )}
    </div>
  );
}
