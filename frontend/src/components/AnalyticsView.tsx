import { useEffect, useState } from "react";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { useStore } from "../store/store";
import { api } from "../api/client";
import type { TaxHarvestResponse, QuantResponse } from "../types";
import { inr, pct, pnlColor, PALETTE } from "../utils";

function corrColor(v: number): string {
  // -1 (red) -> 0 (neutral) -> 1 (green)
  if (v >= 0) {
    const g = Math.round(80 + v * 120);
    return `rgba(82, ${g}, 138, ${0.1 + v * 0.45})`;
  }
  const r = Math.round(180 + Math.abs(v) * 75);
  return `rgba(${r}, 120, 117, ${0.1 + Math.abs(v) * 0.45})`;
}

export default function AnalyticsView() {
  const { sectorAllocation, healthScore, loadDashboard, holdings } = useStore();
  const [tax, setTax] = useState<TaxHarvestResponse | null>(null);
  const [quant, setQuant] = useState<QuantResponse | null>(null);
  const [loadingQuant, setLoadingQuant] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    loadDashboard();
    api.getTaxHarvesting().then(setTax).catch(() => {});
  }, [loadDashboard]);

  const runQuant = async () => {
    setLoadingQuant(true);
    setErr(null);
    try {
      setQuant(await api.getQuant());
    } catch (e: any) {
      setErr(e?.response?.data?.detail || "Quant computation failed.");
    } finally {
      setLoadingQuant(false);
    }
  };

  const pieData = Object.entries(sectorAllocation).map(([name, value]) => ({ name, value }));

  if (holdings.length === 0) {
    return (
      <div className="bg-nordic-panel border border-dashed border-nordic-border rounded-2xl p-16 text-center text-gray-500 text-xs font-mono uppercase tracking-wider leading-relaxed max-w-2xl mx-auto shadow-xl">
        Import a portfolio first to enable analytical insights.
      </div>
    );
  }

  const shortTicker = (t: string) => t.replace(".NS", "").replace(".BO", "");

  return (
    <div className="space-y-8 select-none animate-in fade-in duration-300">
      {/* Header */}
      <div className="border-b border-nordic-border pb-6">
        <h2 className="text-nordic-primary text-2xl font-bold tracking-tight font-sans">Quant Analytics</h2>
        <p className="text-nordic-secondary text-xs font-mono uppercase mt-1">Sector mix, market risk, and tax optimisation</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Sector donut */}
        <div className="bg-nordic-panel border border-nordic-border rounded-2xl p-6 relative overflow-hidden shadow-xl flex flex-col justify-between">
          <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />
          <h3 className="text-nordic-primary font-semibold text-sm tracking-tight mb-4">Sector Allocation</h3>
          <div className="flex-grow flex items-center justify-center">
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={65}
                  outerRadius={95}
                  paddingAngle={3}
                >
                  {pieData.map((_, i) => (
                    <Cell key={i} fill={PALETTE[i % PALETTE.length]} stroke="rgba(7, 8, 10, 0.4)" strokeWidth={2} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v: number) => `${v}%`}
                  contentStyle={{
                    background: "var(--panel-color)",
                    border: "1px solid var(--border-color)",
                    borderRadius: 12,
                    fontFamily: "JetBrains Mono, monospace",
                    fontSize: 11,
                    color: "var(--text-primary)",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          {/* Legend Grid */}
          <div className="grid grid-cols-2 gap-2 mt-4">
            {pieData.map((d, i) => (
              <div key={d.name} className="flex items-center gap-2 text-[10px] uppercase font-mono tracking-wider text-nordic-secondary">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: PALETTE[i % PALETTE.length] }} />
                <span className="truncate">{d.name} ({d.value}%)</span>
              </div>
            ))}
          </div>
        </div>

        {/* Health factors */}
        <div className="bg-nordic-panel border border-nordic-border rounded-2xl p-6 relative overflow-hidden shadow-xl">
          <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />
          <h3 className="text-nordic-primary font-semibold text-sm tracking-tight mb-4">Health Index Breakdown</h3>
          {healthScore ? (
            <div className="space-y-5">
              <div className="flex items-baseline gap-2 pb-4 border-b border-nordic-border/50">
                <span className="text-5xl font-light font-mono text-nordic-accent">
                  {healthScore.score}
                </span>
                <span className="text-nordic-tertiary font-mono text-[10px] uppercase tracking-wider">/ 100 — {healthScore.rating}</span>
              </div>
              <div className="space-y-4">
                {Object.entries(healthScore.factors).map(([k, v]) => (
                  <div key={k} className="group">
                    <div className="flex justify-between text-[10px] uppercase font-mono text-nordic-secondary mb-1.5 tracking-wider">
                      <span className="capitalize">{k.replace(/_/g, " ")}</span>
                      <span className="font-bold text-nordic-primary">{v}</span>
                    </div>
                    {!k.includes("pct") && (
                      <div className="h-1 bg-nordic-bg rounded-full overflow-hidden">
                        <div
                          className="h-full bg-nordic-accent transition-all duration-500"
                          style={{ width: `${Math.min(100, (v / 40) * 100)}%` }}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-nordic-tertiary text-xs font-mono uppercase">No health data available.</p>
          )}
        </div>
      </div>

      {/* Beta & correlation */}
      <div className="bg-nordic-panel border border-nordic-border rounded-2xl p-6 relative overflow-hidden shadow-xl">
        <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />
        <div className="flex items-center justify-between flex-wrap gap-4 mb-6 border-b border-nordic-border pb-4">
          <h3 className="text-nordic-primary font-semibold text-sm tracking-tight">System Covariance &amp; Beta</h3>
          <button
            onClick={runQuant}
            disabled={loadingQuant}
            className="bg-nordic-accent text-[#07080a] font-bold px-4 py-2 rounded-xl text-xs uppercase tracking-wider hover:bg-[#ebd5b9] transition-all cursor-pointer font-mono disabled:opacity-40"
          >
            {loadingQuant ? "Computing…" : "Compute Metrics"}
          </button>
        </div>

        {err && <p className="text-nordic-red font-mono text-xs mb-4">{err}</p>}

        {quant ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="flex flex-col justify-center pr-6 lg:border-r border-nordic-border">
              <span className="text-nordic-tertiary text-[10px] uppercase tracking-widest font-mono">Portfolio Beta</span>
              <p className="text-5xl font-light font-mono text-nordic-primary mt-2">
                {quant.portfolio_beta.toFixed(3)}
              </p>
              <p className="text-nordic-secondary text-xs leading-relaxed mt-4 font-sans font-medium">
                {quant.portfolio_beta > 1
                  ? "Your portfolio is more volatile than the Nifty 50 benchmark."
                  : quant.portfolio_beta > 0
                  ? "Your portfolio is defensive, demonstrating less volatility than the benchmark."
                  : "Covariance calculation complete."}
              </p>
            </div>

            <div className="lg:col-span-2 overflow-x-auto">
              {Object.keys(quant.correlation_matrix).length > 0 ? (
                <table className="text-[10px] border-collapse font-mono w-full">
                  <thead>
                    <tr>
                      <th className="p-2 border-b border-nordic-border"></th>
                      {quant.tickers.map((t) => (
                        <th key={t} className="p-2 text-nordic-secondary border-b border-nordic-border text-center">
                          {shortTicker(t)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {quant.tickers.map((row) => (
                      <tr key={row}>
                        <td className="p-2 text-nordic-secondary text-right border-r border-nordic-border font-bold">
                          {shortTicker(row)}
                        </td>
                        {quant.tickers.map((col) => {
                          const v = quant.correlation_matrix[row]?.[col] ?? 0;
                          return (
                            <td
                              key={col}
                              className="p-2.5 text-center text-nordic-primary border border-nordic-bg/50"
                              style={{ backgroundColor: corrColor(v) }}
                              title={`${shortTicker(row)} vs ${shortTicker(col)}: ${v}`}
                            >
                              {v.toFixed(2)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-nordic-tertiary text-xs font-mono uppercase">Correlation matrix unavailable.</p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-nordic-secondary text-xs font-mono uppercase py-4">
            Click “Compute Metrics” to calculate 1-year historical correlations.
          </p>
        )}
      </div>

      {/* Tax harvesting */}
      <div className="bg-nordic-panel border border-nordic-border rounded-2xl p-6 relative overflow-hidden shadow-xl">
        <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />
        <h3 className="text-nordic-primary font-semibold text-sm tracking-tight mb-4">Tax-Loss Harvesting</h3>
        {tax ? (
          tax.candidates.length > 0 ? (
            <div className="space-y-6">
              <div className="flex flex-wrap gap-8 py-4 border-b border-nordic-border/50 bg-nordic-primary/[0.005] px-4 rounded-xl">
                <div>
                  <p className="text-nordic-tertiary text-[10px] uppercase tracking-widest font-mono">Unrealized Loss</p>
                  <p className="text-2xl font-light font-mono text-nordic-red mt-1">
                    {inr(tax.total_unrealized_loss)}
                  </p>
                </div>
                <div>
                  <p className="text-nordic-tertiary text-[10px] uppercase tracking-widest font-mono">Est. Tax Saving</p>
                  <p className="text-2xl font-light font-mono text-nordic-green mt-1">
                    {inr(tax.estimated_tax_saving)}
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-nordic-tertiary text-[10px] uppercase tracking-widest font-mono border-b border-nordic-border bg-nordic-primary/[0.01]">
                      <th className="text-left py-3 px-4 font-medium">Stock</th>
                      <th className="text-right py-3 px-4 font-medium">Qty</th>
                      <th className="text-right py-3 px-4 font-medium">P&L</th>
                      <th className="text-right py-3 px-4 font-medium">Tax Term</th>
                      <th className="text-right py-3 px-4 font-medium">Potential Saving</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-nordic-border/50">
                    {tax.candidates.map((c) => (
                      <tr key={c.ticker} className="hover:bg-nordic-primary/[0.005] transition-colors">
                        <td className="py-3 px-4">
                          <div className="text-nordic-primary font-bold text-sm tracking-tight">{c.company_name}</div>
                          <div className="text-nordic-tertiary text-[10px] font-mono uppercase mt-0.5">{c.ticker}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-nordic-secondary">{c.quantity}</td>
                        <td className={`py-3 px-4 text-right font-mono font-medium ${pnlColor(c.pnl_absolute)}`}>
                          <div>{inr(c.pnl_absolute)}</div>
                          <div className="text-[10px] opacity-80 mt-0.5">{pct(c.pnl_percentage)}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          <span className={`text-[9px] font-mono px-2.5 py-1 rounded-full uppercase tracking-wider ${
                            c.gain_type.includes("LTCG")
                              ? "bg-amber-500/10 text-nordic-accent border border-nordic-accent/15"
                              : "bg-nordic-green-bg text-nordic-green border border-nordic-green/15"
                          }`}>
                            {c.gain_type.split(" ")[0]}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-nordic-green font-semibold">
                          {inr(c.potential_saving)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-nordic-tertiary text-[10px] font-mono leading-relaxed uppercase border-t border-nordic-border/50 pt-4">{tax.disclaimer}</p>
            </div>
          ) : (
            <p className="text-nordic-secondary text-xs font-mono uppercase py-4">
              No loss-making holdings — nothing to harvest right now.
            </p>
          )
        ) : (
          <p className="text-nordic-tertiary text-xs font-mono uppercase py-4 animate-pulse">Retrieving tax lots…</p>
        )}
      </div>
    </div>
  );
}
