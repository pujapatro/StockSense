import { useStore } from "../store/store";

interface SidebarProps {
  active: string;
  onNavigate: (view: string) => void;
  aiConfigured: boolean;
}

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: "▤" },
  { id: "analytics", label: "Analytics", icon: "📊" },
  { id: "ai", label: "AI Assistant", icon: "✦" },
  { id: "watchlist", label: "Watchlist", icon: "★" },
  { id: "news", label: "Market News", icon: "📰" },
];

export default function Sidebar({ active, onNavigate }: SidebarProps) {
  const logout = useStore((state) => state.logout);
  const email = useStore((state) => state.userEmail);

  return (
    <aside className="w-64 shrink-0 flex flex-col h-screen p-4 pr-0 select-none">
      <div className="flex-1 bg-nordic-panel border border-nordic-border rounded-2xl flex flex-col justify-between overflow-hidden shadow-2xl relative">
        <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />
        
        <div>
          {/* Logo Header */}
          <div className="px-6 py-6 border-b border-nordic-border flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#dfc39a] to-[#f8e8d0] flex items-center justify-center shadow-lg shadow-[#dfc39a]/10">
              <span className="text-[#07080a] text-sm font-bold">◈</span>
            </div>
            <div>
              <h1 className="text-nordic-primary font-bold text-sm tracking-tight leading-none">StockSense</h1>
              <p className="text-nordic-tertiary text-[10px] tracking-wider uppercase mt-1">Intelligence</p>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="py-6 px-3 space-y-1">
            {NAV.map((item) => {
              const isActive = active === item.id;
              return (
                <button
                   key={item.id}
                   onClick={() => onNavigate(item.id)}
                   className={`w-full flex items-center gap-3 px-4 py-3 text-xs uppercase tracking-wider rounded-xl transition-all duration-200 cursor-pointer ${
                    isActive
                       ? "bg-nordic-primary/[0.04] text-nordic-accent font-semibold border-l-2 border-nordic-accent"
                       : "text-nordic-secondary hover:text-nordic-primary hover:bg-nordic-primary/[0.02] border-l-2 border-transparent"
                  }`}
                >
                  <span className="text-sm">{item.icon}</span>
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer Area */}
        <div>
          <div className="px-6 py-4 border-t border-nordic-border bg-nordic-primary/[0.01] flex flex-col gap-2 font-mono">
            <div className="text-[10px] text-nordic-tertiary truncate" title={email || ""}>
              <span className="text-nordic-accent">•</span> {email || "demo"}
            </div>
            <button
              onClick={logout}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-nordic-red/10 border border-nordic-red/25 hover:border-nordic-red text-nordic-red text-[11px] uppercase tracking-wider rounded-lg transition-all duration-200 cursor-pointer hover:bg-nordic-red/20 font-sans"
            >
              Log Out
            </button>
          </div>

          <div className="px-6 py-4 border-t border-nordic-border text-[9px] text-nordic-tertiary tracking-wider font-mono">
            <p>NIFTY 50 BENCHMARK</p>
            <p className="mt-0.5">REFRESH • 15 MIN</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
