import { useEffect, useRef, useState } from "react";
import { useStore } from "../store/store";
import { inr, pct, pnlColor } from "../utils";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Treemap,
} from "recharts";
import { api } from "../api/client";
import type { Holding, WatchlistSignal } from "../types";

// Helper to calculate heatmap cell colors dynamically based on light/dark theme
const getHeatmapColor = (change: number, theme: "dark" | "light") => {
  const val = Math.max(-3, Math.min(3, change));
  const nr = theme === "dark" ? 13 : 255;
  const ng = theme === "dark" ? 15 : 255;
  const nb = theme === "dark" ? 18 : 255;
  
  if (val < 0) {
    const rr = theme === "dark" ? 255 : 220;
    const rg = theme === "dark" ? 120 : 38;
    const rb = theme === "dark" ? 117 : 38;
    const pct = Math.abs(val) / 3;
    const r = Math.round(nr + (rr - nr) * pct);
    const g = Math.round(ng + (rg - ng) * pct);
    const b = Math.round(nb + (rb - nb) * pct);
    return `rgb(${r}, ${g}, ${b})`;
  } else {
    const gr = theme === "dark" ? 82 : 22;
    const gg = theme === "dark" ? 196 : 163;
    const gb = theme === "dark" ? 138 : 74;
    const pct = val / 3;
    const r = Math.round(nr + (gr - nr) * pct);
    const g = Math.round(ng + (gg - ng) * pct);
    const b = Math.round(nb + (gb - nb) * pct);
    return `rgb(${r}, ${g}, ${b})`;
  }
};

// Custom Treemap Cell Content Renderer
const CustomTreemapNode = (props: any) => {
  const { x, y, width, height, name, change, depth, theme, handleRowClick, holding } = props;
  
  if (depth === 1) {
    return (
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        fill="none"
        stroke="var(--text-tertiary)"
        strokeWidth={1}
        strokeOpacity={0.15}
      />
    );
  }
  
  const fill = getHeatmapColor(change || 0, theme);
  const showText = width > 50 && height > 35;
  
  return (
    <g 
      transform={`translate(${x},${y})`} 
      onClick={() => {
        if (holding) {
          handleRowClick(holding);
        }
      }} 
      className="cursor-pointer"
    >
      <rect
        width={width}
        height={height}
        fill={fill}
        stroke="var(--border-color)"
        strokeWidth={1}
        className="transition-all duration-300 hover:brightness-110"
      />
      {showText && (
        <foreignObject width={width} height={height} className="pointer-events-none select-none p-1.5 overflow-hidden">
          <div className="flex flex-col h-full justify-between font-sans text-[9px] uppercase tracking-wider text-white select-none">
            <span className="font-bold opacity-90 truncate leading-tight drop-shadow">{name}</span>
            <span className="font-semibold opacity-75 mt-0.5 drop-shadow">
              {change >= 0 ? "+" : ""}{(change || 0).toFixed(1)}%
            </span>
          </div>
        </foreignObject>
      )}
    </g>
  );
};

function SummaryMetric({
  label,
  value,
  sub,
  subColor,
}: {
  label: string;
  value: string;
  sub?: string;
  subColor?: string;
}) {
  return (
    <div className="p-6 flex flex-col justify-between">
      <div>
        <p className="text-nordic-tertiary text-[10px] uppercase tracking-widest font-sans">{label}</p>
        <p className="text-nordic-primary text-2xl font-light tracking-tight mt-2 font-sans">{value}</p>
      </div>
      {sub && (
        <p className={`text-xs mt-2 font-sans font-medium ${subColor || "text-nordic-secondary"}`}>
          {sub}
        </p>
      )}
    </div>
  );
}

export default function Dashboard() {
  const {
    holdings,
    summary,
    healthScore,
    portfolioHistory,
    loading,
    error,
    loadDashboard,
    importFile,
    refreshPrices,
    setError,
    theme,
  } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);

  const [selectedHolding, setSelectedHolding] = useState<Holding | null>(null);
  const [liveSignal, setLiveSignal] = useState<WatchlistSignal | null>(null);
  const [loadingSignal, setLoadingSignal] = useState<boolean>(false);
  const [visualMode, setVisualMode] = useState<"trend" | "heatmap">("trend");

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) importFile(file);
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleRowClick = async (holding: Holding) => {
    setSelectedHolding(holding);
    setLiveSignal(null);
    setLoadingSignal(true);
    try {
      const signal = await api.getHoldingSignal(holding.ticker);
      setLiveSignal(signal);
    } catch (e) {
      console.error("Failed to load holding signal:", e);
    } finally {
      setLoadingSignal(false);
    }
  };

  const getTaxStatus = (purchaseDateStr?: string | null) => {
    if (!purchaseDateStr) return { status: "Unknown", daysHeld: null, daysToLtcg: null };
    
    const purchaseDate = new Date(purchaseDateStr);
    const today = new Date();
    const diffTime = Math.abs(today.getTime() - purchaseDate.getTime());
    const daysHeld = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    
    if (daysHeld > 365) {
      return { status: "LTCG", daysHeld, daysToLtcg: 0 };
    } else {
      return { status: "STCG", daysHeld, daysToLtcg: 365 - daysHeld };
    }
  };

  const buildTreemapData = () => {
    if (!holdings || holdings.length === 0) return [];
    const sectorsMap: Record<string, { name: string; value: number; change: number; children: any[] }> = {};
    
    holdings.forEach((h) => {
      const sector = h.sector || "Unknown";
      if (!sectorsMap[sector]) {
        sectorsMap[sector] = {
          name: sector,
          value: 0,
          change: 0,
          children: []
        };
      }
      sectorsMap[sector].value += h.current_value;
      sectorsMap[sector].children.push({
        name: h.company_name,
        ticker: h.ticker,
        value: h.current_value,
        change: h.pnl_percentage || 0,
        holding: h
      });
    });
    
    Object.values(sectorsMap).forEach((sec) => {
      let totalSecValue = sec.value || 1;
      let weightedChange = 0;
      sec.children.forEach((child) => {
        weightedChange += (child.value / totalSecValue) * child.change;
      });
      sec.change = weightedChange;
    });
    
    return Object.values(sectorsMap);
  };

  return (
    <div className="space-y-8 select-none animate-in fade-in duration-300">
      {/* Header & Controls */}
      <div className="flex items-center justify-between flex-wrap gap-4 border-b border-nordic-border pb-6">
        <div>
          <h2 className="text-nordic-primary text-2xl font-bold tracking-tight">Portfolio</h2>
          <p className="text-nordic-tertiary text-xs font-sans uppercase mt-1">Live Valuation • NSE via Yahoo Finance</p>
        </div>
        <div className="flex gap-2 font-sans">
          <button
            onClick={() => fileRef.current?.click()}
            className="bg-nordic-accent text-[#07080a] font-bold px-4 py-2 rounded-xl text-xs uppercase tracking-wider hover:bg-[#ebd5b9] transition-all cursor-pointer shadow-lg shadow-nordic-accent/5"
          >
            Import CSV
          </button>
          <button
            onClick={refreshPrices}
            disabled={loading || holdings.length === 0}
            className="bg-[#0d0f12] border border-nordic-border text-nordic-primary px-4 py-2 rounded-xl text-xs uppercase tracking-wider hover:bg-nordic-primary/[0.02] transition-colors disabled:opacity-40 cursor-pointer"
          >
            {loading ? "…" : "↻ Refresh"}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            onChange={onFile}
            className="hidden"
          />
        </div>
      </div>

      {error && (
        <div className="bg-nordic-red-bg border border-nordic-red/20 text-nordic-red text-xs rounded-xl px-4 py-3.5 flex justify-between font-sans items-center">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="font-bold hover:text-red-300 text-sm">
            ✕
          </button>
        </div>
      )}

      {summary && summary.holdings_count > 0 ? (
        <>
          {/* Valuation Hero & Performance Metrics Grid */}
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="text-[10px] font-sans uppercase text-nordic-tertiary tracking-widest block mb-1">Net Valuation</span>
                <div className="flex items-baseline gap-3">
                  <h1 className="text-nordic-primary text-5xl font-light tracking-tight font-sans">
                    {inr(summary.total_current)}
                  </h1>
                  <span className={`text-xs font-sans font-bold px-2 py-0.5 rounded ${pnlColor(summary.day_change_abs)} bg-nordic-primary/[0.02] border border-nordic-border`}>
                    {summary.day_change_pct >= 0 ? "+" : ""}{pct(summary.day_change_pct)} (TODAY)
                  </span>
                </div>
              </div>
            </div>

            {/* Swiss Grid Metrics Panel */}
            <div className="bg-nordic-panel border border-nordic-border rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-nordic-border overflow-hidden shadow-2xl relative">
              <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />
              <SummaryMetric label="Invested Capital" value={inr(summary.total_invested)} />
              <SummaryMetric
                label="Total Returns"
                value={inr(summary.total_pnl)}
                sub={pct(summary.total_pnl_percentage)}
                subColor={pnlColor(summary.total_pnl)}
              />
              <SummaryMetric
                label="Day returns"
                value={(summary.day_change_abs >= 0 ? "+" : "") + inr(summary.day_change_abs)}
                sub={(summary.day_change_pct >= 0 ? "+" : "") + pct(summary.day_change_pct)}
                subColor={pnlColor(summary.day_change_abs)}
              />
              <SummaryMetric
                label="Health Index"
                value={healthScore ? `${healthScore.score}/100` : "—"}
                sub={healthScore?.rating}
                subColor="text-nordic-accent"
              />
              <SummaryMetric
                label="Active assets"
                value={String(summary.holdings_count)}
                sub="Holdings count"
                subColor="text-nordic-tertiary"
              />
            </div>
          </div>

          {/* Historical Chart Card */}
          {portfolioHistory && portfolioHistory.length > 0 && (
            <div className="bg-nordic-panel border border-nordic-border rounded-2xl p-6 shadow-2xl relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-nordic-primary font-semibold text-sm tracking-tight">
                    {visualMode === "trend" ? "Portfolio Valuation Trend" : "Portfolio Asset Allocation"}
                  </h3>
                  <p className="text-nordic-tertiary text-[10px] font-sans uppercase mt-0.5">
                    {visualMode === "trend" ? "Last 30 Days NAV" : "Finviz-Style Sector Heatmap"}
                  </p>
                </div>
                <div className="flex bg-[#0d0f12] border border-nordic-border rounded-xl p-0.5 text-[9px] font-sans">
                  <button
                    onClick={() => setVisualMode("trend")}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      visualMode === "trend" ? "bg-nordic-accent text-[#07080a] font-bold" : "text-nordic-secondary hover:text-nordic-primary"
                    }`}
                  >
                    Trend Chart
                  </button>
                  <button
                    onClick={() => setVisualMode("heatmap")}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      visualMode === "heatmap" ? "bg-nordic-accent text-[#07080a] font-bold" : "text-nordic-secondary hover:text-nordic-primary"
                    }`}
                  >
                    Heatmap
                  </button>
                </div>
              </div>
              <div className="h-64 w-full">
                {visualMode === "trend" ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={portfolioHistory}
                      margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--accent-color)" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="var(--accent-color)" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
                      <XAxis
                        dataKey="date"
                        stroke="var(--text-tertiary)"
                        fontSize={10}
                        tickLine={false}
                        axisLine={false}
                        dy={10}
                        tickFormatter={(dateStr) => {
                          try {
                            const date = new Date(dateStr);
                            return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
                          } catch (e) {
                            return dateStr;
                          }
                        }}
                      />
                      <YAxis
                        stroke="var(--text-tertiary)"
                        fontSize={10}
                        tickLine={false}
                        axisLine={false}
                        dx={-5}
                        tickFormatter={(val) => {
                          if (val >= 10000000) return `₹${(val / 10000000).toFixed(1)}Cr`;
                          if (val >= 100000) return `₹${(val / 100000).toFixed(1)}L`;
                          if (val >= 1000) return `₹${(val / 1000).toFixed(0)}k`;
                          return `₹${val}`;
                        }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--panel-color)",
                          borderColor: "var(--border-color)",
                          borderRadius: "12px",
                          boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.3)",
                        }}
                        labelStyle={{
                          color: "var(--text-secondary)",
                          fontSize: "10px",
                          fontFamily: "monospace",
                          textTransform: "uppercase",
                        }}
                        itemStyle={{
                          color: "var(--text-primary)",
                          fontWeight: 600,
                          fontSize: "12px",
                        }}
                        formatter={(value: any) => [inr(Number(value)), "Net Worth"]}
                        labelFormatter={(label) => {
                          try {
                            const date = new Date(label);
                            return date.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
                          } catch (e) {
                            return label;
                          }
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="value"
                        stroke="var(--accent-color)"
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#chartGradient)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <Treemap
                      data={buildTreemapData()}
                      dataKey="value"
                      stroke="var(--border-color)"
                      fill="var(--accent-color)"
                      content={<CustomTreemapNode theme={theme} handleRowClick={handleRowClick} />}
                    />
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          )}

          {/* Health Insights */}
          {healthScore && healthScore.notes.length > 0 && (
            <div className="bg-nordic-panel border border-nordic-border rounded-2xl p-6 relative overflow-hidden shadow-xl">
              <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />
              <p className="text-nordic-tertiary text-[10px] uppercase tracking-widest font-sans mb-4">
                Health Insights
              </p>
              <ul className="space-y-2.5">
                {healthScore.notes.map((n, i) => (
                  <li key={i} className="text-nordic-secondary text-xs leading-relaxed flex gap-2.5 items-start">
                    <span className="text-nordic-accent font-bold mt-0.5">•</span>
                    <span>{n}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Holdings List */}
          <div className="bg-nordic-panel border border-nordic-border rounded-2xl overflow-hidden shadow-2xl relative">
            <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />
            <div className="px-6 py-4 border-b border-nordic-border flex justify-between items-center bg-nordic-primary/[0.01]">
              <h3 className="text-nordic-primary font-semibold text-sm tracking-tight">
                Holdings
              </h3>
              <span className="text-[10px] font-sans text-nordic-tertiary uppercase tracking-widest bg-nordic-primary/[0.03] border border-nordic-border px-2.5 py-1 rounded-lg">
                Assets: {summary.holdings_count}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-nordic-tertiary text-[10px] uppercase tracking-widest font-sans border-b border-nordic-border bg-nordic-primary/[0.01]">
                    <th className="text-left px-6 py-3.5 font-medium">Stock</th>
                    <th className="text-left px-6 py-3.5 font-medium">Sector</th>
                    <th className="text-right px-6 py-3.5 font-medium">Qty</th>
                    <th className="text-right px-6 py-3.5 font-medium">Avg Buy</th>
                    <th className="text-right px-6 py-3.5 font-medium">LTP</th>
                    <th className="text-right px-6 py-3.5 font-medium">Invested</th>
                    <th className="text-right px-6 py-3.5 font-medium">Current</th>
                    <th className="text-right px-6 py-3.5 font-medium">Day Change</th>
                    <th className="text-right px-6 py-3.5 font-medium">P&L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-nordic-border/50">
                  {holdings.map((h) => (
                    <tr
                      key={h.id}
                      onClick={() => handleRowClick(h)}
                      className="hover:bg-nordic-primary/[0.02] transition-colors cursor-pointer"
                    >
                      <td className="px-6 py-4">
                        <div className="text-nordic-primary font-bold text-sm tracking-tight">{h.company_name}</div>
                        <div className="text-nordic-tertiary text-[10px] font-sans uppercase mt-0.5">{h.ticker}</div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="border border-nordic-border bg-nordic-primary/[0.02] text-nordic-secondary text-[9px] px-2.5 py-1 rounded-full uppercase tracking-wider font-sans">
                          {h.sector}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right font-sans text-nordic-secondary">
                        {h.quantity}
                      </td>
                      <td className="px-6 py-4 text-right font-sans text-nordic-secondary">
                        {inr(h.avg_buy_price)}
                      </td>
                      <td className="px-6 py-4 text-right font-sans text-nordic-secondary">
                        {inr(h.current_price)}
                      </td>
                      <td className="px-6 py-4 text-right font-sans text-nordic-secondary">
                        {inr(h.invested_value)}
                      </td>
                      <td className="px-6 py-4 text-right font-sans text-nordic-primary font-semibold">
                        {inr(h.current_value)}
                      </td>
                      <td className={`px-6 py-4 text-right font-sans font-medium ${pnlColor(h.day_change_abs || 0)}`}>
                        <div>{(h.day_change_abs || 0) >= 0 ? "+" : ""}{inr(h.day_change_abs || 0)}</div>
                        <div className="text-[10px] opacity-80 mt-0.5">{(h.day_change_pct || 0) >= 0 ? "+" : ""}{pct(h.day_change_pct || 0)}</div>
                      </td>
                      <td className={`px-6 py-4 text-right font-sans font-semibold ${pnlColor(h.pnl_absolute)}`}>
                        <div>{inr(h.pnl_absolute)}</div>
                        <div className="text-[10px] opacity-80 mt-0.5">{pct(h.pnl_percentage)}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-nordic-panel border border-dashed border-nordic-border rounded-2xl p-16 text-center max-w-2xl mx-auto shadow-xl relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />
          <div className="text-3xl font-extralight text-nordic-accent mb-4">◈</div>
          <p className="text-nordic-primary text-lg font-light tracking-tight">No holdings imported yet</p>
          <p className="text-nordic-tertiary text-xs mt-3 max-w-sm mx-auto leading-relaxed font-sans uppercase">
            Export your holdings from Groww as a CSV and click “Import CSV” above to initialize your terminal.
          </p>
          <button
            onClick={() => fileRef.current?.click()}
            className="mt-8 bg-nordic-accent text-[#07080a] font-bold px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider hover:bg-[#ebd5b9] transition-all cursor-pointer shadow-lg shadow-nordic-accent/5"
          >
            Import CSV File
          </button>
        </div>
      )}

      {/* Drilldown Modal */}
      {selectedHolding && (() => {
        const tax = getTaxStatus(selectedHolding.purchase_date);
        const weight = summary ? ((selectedHolding.current_value / summary.total_current) * 100).toFixed(1) : "0";
        
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-[#0d0f12] border border-nordic-border rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl relative animate-in zoom-in-95 duration-200">
              
              {/* Subtle top glow */}
              <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-nordic-accent/30 to-transparent" />
              
              {/* Modal Header */}
              <div className="px-6 py-5 border-b border-nordic-border flex justify-between items-start bg-nordic-primary/[0.01]">
                <div>
                  <span className="text-[9px] font-sans text-nordic-tertiary uppercase tracking-widest bg-nordic-primary/[0.03] border border-nordic-border px-2 py-0.5 rounded uppercase">
                    {selectedHolding.sector}
                  </span>
                  <h3 className="text-nordic-primary font-bold text-lg mt-1 tracking-tight">
                    {selectedHolding.company_name}
                  </h3>
                  <p className="text-nordic-tertiary text-xs font-sans uppercase mt-0.5">
                    {selectedHolding.ticker} • {weight}% of Portfolio
                  </p>
                </div>
                <button
                  onClick={() => setSelectedHolding(null)}
                  className="text-nordic-tertiary hover:text-nordic-primary transition-colors w-8 h-8 rounded-xl border border-nordic-border flex items-center justify-center cursor-pointer hover:bg-nordic-primary/[0.02]"
                >
                  ✕
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6 max-h-[80vh] overflow-y-auto">
                
                {/* Column 1: Investment Details */}
                <div className="space-y-4">
                  <h4 className="text-[10px] font-sans uppercase text-nordic-tertiary tracking-widest border-b border-nordic-border pb-2">
                    Holding Details
                  </h4>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-nordic-tertiary text-[10px] font-sans uppercase">Quantity</p>
                      <p className="text-nordic-primary font-medium text-sm font-sans mt-0.5">{selectedHolding.quantity}</p>
                    </div>
                    <div>
                      <p className="text-nordic-tertiary text-[10px] font-sans uppercase">Avg Buy Price</p>
                      <p className="text-nordic-primary font-medium text-sm font-sans mt-0.5">{inr(selectedHolding.avg_buy_price)}</p>
                    </div>
                    <div>
                      <p className="text-nordic-tertiary text-[10px] font-sans uppercase">Last Traded Price</p>
                      <p className="text-nordic-primary font-medium text-sm font-sans mt-0.5">{inr(selectedHolding.current_price)}</p>
                    </div>
                    <div>
                      <p className="text-nordic-tertiary text-[10px] font-sans uppercase">Invested Value</p>
                      <p className="text-nordic-primary font-medium text-sm font-sans mt-0.5">{inr(selectedHolding.invested_value)}</p>
                    </div>
                  </div>

                  <div className="bg-nordic-primary/[0.01] border border-nordic-border p-4 rounded-xl mt-4">
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="text-nordic-tertiary text-[10px] font-sans uppercase">Current Value</p>
                        <p className="text-nordic-primary text-lg font-semibold font-sans mt-0.5">{inr(selectedHolding.current_value)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-nordic-tertiary text-[10px] font-sans uppercase">Total Return</p>
                        <p className={`text-sm font-bold font-sans mt-0.5 ${pnlColor(selectedHolding.pnl_absolute)}`}>
                          {selectedHolding.pnl_absolute >= 0 ? "+" : ""}{inr(selectedHolding.pnl_absolute)} ({pct(selectedHolding.pnl_percentage)})
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Column 2: Tax Status & Technical Indicators */}
                <div className="space-y-6">
                  {/* Tax Block */}
                  <div className="space-y-3">
                    <h4 className="text-[10px] font-sans uppercase text-nordic-tertiary tracking-widest border-b border-nordic-border pb-2">
                      Indian Tax Classification
                    </h4>
                    
                    {selectedHolding.purchase_date ? (
                      <div className="bg-nordic-primary/[0.01] border border-nordic-border p-4 rounded-xl space-y-3">
                        <div className="flex justify-between items-center">
                          <div>
                            <p className="text-nordic-tertiary text-[10px] font-sans uppercase">Acquisition Date</p>
                            <p className="text-nordic-primary font-medium text-xs mt-0.5">
                              {new Date(selectedHolding.purchase_date).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "long",
                                year: "numeric"
                              })}
                            </p>
                          </div>
                          <span className={`text-[10px] font-sans font-bold px-2.5 py-1 rounded-lg border uppercase tracking-wider ${
                            tax.status === "LTCG" 
                              ? "bg-green-500/10 text-green-400 border-green-500/20" 
                              : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                          }`}>
                            {tax.status} (Equity)
                          </span>
                        </div>
                        
                        <div>
                          <div className="flex justify-between text-[10px] font-sans text-nordic-secondary mb-1">
                            <span>Days Held: {tax.daysHeld}</span>
                            <span>Target: 365 Days</span>
                          </div>
                          
                          {/* Progress Bar */}
                          <div className="w-full bg-white/5 rounded-full h-1.5 overflow-hidden">
                            <div 
                              className={`h-full rounded-full transition-all duration-500 ${
                                tax.status === "LTCG" ? "bg-green-400" : "bg-amber-400"
                              }`}
                              style={{ width: `${Math.min(100, ((tax.daysHeld || 0) / 365) * 100)}%` }}
                            />
                          </div>
                          
                          {tax.status === "STCG" ? (
                            <p className="text-[10px] text-amber-400 font-sans mt-2 flex items-center gap-1.5">
                              <span>⚠️</span>
                              <span>{tax.daysToLtcg} days remaining until LTCG (lower 12.5% tax rate).</span>
                            </p>
                          ) : (
                            <p className="text-[10px] text-green-400 font-sans mt-2 flex items-center gap-1.5">
                              <span>✓</span>
                              <span>Qualified for LTCG. Long-term tax rates apply (12.5% vs 20% STCG).</span>
                            </p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="bg-nordic-primary/[0.01] border border-dashed border-nordic-border p-4 rounded-xl text-center">
                        <p className="text-nordic-secondary text-xs">No purchase date imported.</p>
                        <p className="text-nordic-tertiary text-[10px] font-sans uppercase mt-1">
                          Tax countdown requires 'Purchase Date' column in imported CSV.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Technical indicators block */}
                  <div className="space-y-3">
                    <h4 className="text-[10px] font-sans uppercase text-nordic-tertiary tracking-widest border-b border-nordic-border pb-2">
                      Live Technical Signal
                    </h4>
                    
                    {loadingSignal ? (
                      <div className="bg-nordic-primary/[0.01] border border-nordic-border p-4 rounded-xl flex flex-col items-center justify-center h-28 space-y-2">
                        <div className="w-5 h-5 border-2 border-nordic-accent border-t-transparent rounded-full animate-spin" />
                        <p className="text-nordic-tertiary text-[10px] font-sans uppercase tracking-wider">Analyzing 50-DMA trend...</p>
                      </div>
                    ) : liveSignal ? (
                      <div className="bg-nordic-primary/[0.01] border border-nordic-border p-4 rounded-xl space-y-3 animate-in fade-in duration-300">
                        <div className="flex justify-between items-center">
                          <div>
                            <p className="text-nordic-tertiary text-[10px] font-sans uppercase">50-Day SMA</p>
                            <p className="text-nordic-primary font-semibold text-sm font-sans mt-0.5">{inr(liveSignal.ma_50)}</p>
                          </div>
                          <span className={`text-[10px] font-sans font-bold px-2.5 py-1 rounded-lg border uppercase tracking-wider ${
                            liveSignal.signal.includes("Buy") 
                              ? "bg-green-500/10 text-green-400 border-green-500/20" 
                              : liveSignal.signal.includes("Sell")
                              ? "bg-red-500/10 text-red-400 border-red-500/20"
                              : "bg-gray-500/10 text-nordic-secondary border-gray-500/20"
                          }`}>
                            {liveSignal.signal}
                          </span>
                        </div>
                        
                        <div>
                          <p className="text-nordic-tertiary text-[10px] font-sans uppercase">Trend Analysis</p>
                          <p className="text-nordic-secondary text-xs leading-relaxed mt-1 font-sans">{liveSignal.rationale}</p>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-nordic-primary/[0.01] border border-nordic-border p-4 rounded-xl text-center">
                        <p className="text-nordic-tertiary text-xs">Failed to fetch technical indicators.</p>
                      </div>
                    )}
                  </div>

                  {/* Consensus Analyst Target Gauge */}
                  {liveSignal && liveSignal.target_mean && liveSignal.target_low && liveSignal.target_high && (() => {
                    const current = selectedHolding.current_price;
                    const mean = liveSignal.target_mean;
                    const low = liveSignal.target_low;
                    const high = liveSignal.target_high;
                    
                    const range = high - low;
                    const currentPos = range > 0 ? ((current - low) / range) * 100 : 50;
                    const meanPos = range > 0 ? ((mean - low) / range) * 100 : 50;
                    
                    const upsidePct = ((mean - current) / current) * 100;
                    const isUpside = upsidePct > 0;
                    
                    return (
                      <div className="bg-nordic-primary/[0.01] border border-nordic-border p-4 rounded-xl space-y-4 animate-in fade-in duration-300">
                        <div className="flex justify-between items-center">
                          <div>
                            <p className="text-nordic-tertiary text-[10px] font-sans uppercase">Consensus Target</p>
                            <p className="text-nordic-primary font-semibold text-sm font-sans mt-0.5">{inr(mean)}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-nordic-tertiary text-[10px] font-sans uppercase">Implied Upside</p>
                            <p className={`text-xs font-bold font-sans mt-0.5 ${isUpside ? "text-green-400" : "text-red-400"}`}>
                              {isUpside ? "+" : ""}{upsidePct.toFixed(1)}%
                            </p>
                          </div>
                        </div>
                        
                        <div className="space-y-1.5 relative pt-4">
                          <div className="w-full h-1 bg-white/5 rounded-full relative">
                            {/* Mean Target Line */}
                            <div 
                              className="absolute top-1/2 -translate-y-1/2 w-1.5 h-3 bg-nordic-accent/60 rounded-full"
                              style={{ left: `${Math.min(100, Math.max(0, meanPos))}%` }}
                            />
                            {/* Current price pin */}
                            <div 
                              className="absolute top-1/2 -translate-y-1/2 -ml-1 w-2.5 h-2.5 bg-white border border-nordic-border rounded-full shadow-lg"
                              style={{ left: `${Math.min(100, Math.max(0, currentPos))}%` }}
                            />
                          </div>
                          
                          <div className="flex justify-between text-[8px] font-sans text-nordic-tertiary">
                            <span>Low: {inr(low)}</span>
                            <span className="text-nordic-accent/60">Mean Consensus</span>
                            <span>High: {inr(high)}</span>
                          </div>
                        </div>
                        
                        <p className="text-[10px] text-nordic-secondary font-sans leading-relaxed">
                          {isUpside ? (
                            <span>📈 Trading below consensus mean. Potential upside of <strong className="text-green-400">{upsidePct.toFixed(1)}%</strong>.</span>
                          ) : (
                            <span>📉 Trading above consensus mean by <strong className="text-red-400">{Math.abs(upsidePct).toFixed(1)}%</strong>.</span>
                          )}
                        </p>
                      </div>
                    );
                  })()}

                </div>

              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}



















