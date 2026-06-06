import { useEffect, useState } from "react";
import { useStore } from "../store/store";

function signalColor(signal: string): string {
  const s = signal.toLowerCase();
  if (s.includes("strong buy")) return "bg-nordic-green-bg text-nordic-green border border-nordic-green/10";
  if (s.includes("buy")) return "bg-nordic-green-bg/60 text-nordic-green border border-nordic-green/5";
  if (s.includes("strong sell")) return "bg-nordic-red-bg text-nordic-red border border-nordic-red/10";
  if (s.includes("sell")) return "bg-nordic-red-bg/60 text-nordic-red border border-nordic-red/5";
  return "bg-nordic-primary/[0.02] text-nordic-secondary border border-nordic-border";
}

export default function Watchlist() {
  const { watchlist, loadWatchlist, addWatchlist, removeWatchlist } = useStore();
  const [ticker, setTicker] = useState("");
  const [target, setTarget] = useState("");

  useEffect(() => {
    loadWatchlist();
  }, [loadWatchlist]);

  const add = () => {
    if (!ticker.trim()) return;
    addWatchlist(ticker.trim(), parseFloat(target) || 0);
    setTicker("");
    setTarget("");
  };

  return (
    <div className="space-y-8 select-none animate-in fade-in duration-300">
      {/* Header */}
      <div className="border-b border-nordic-border pb-6">
        <h2 className="text-nordic-primary text-2xl font-bold tracking-tight">Watchlist</h2>
        <p className="text-nordic-tertiary text-xs font-sans uppercase mt-1">Technical analysis vs 50-day moving average</p>
      </div>

      {/* Add Form Panel */}
      <div className="bg-nordic-panel border border-nordic-border rounded-2xl p-6 flex flex-wrap gap-4 items-end relative overflow-hidden shadow-xl">
        <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />
        <div className="flex-1 min-w-[200px]">
          <label className="text-nordic-tertiary text-[10px] uppercase tracking-widest font-sans block mb-2">Ticker (e.g. RELIANCE)</label>
          <input
            value={ticker}
            onChange={(e) => setTicker(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && add()}
            placeholder="TICKER.NS"
            className="w-full bg-nordic-bg border border-nordic-border focus:border-nordic-accent/50 rounded-xl px-4 py-2.5 text-sm text-nordic-primary font-sans outline-none transition-all"
          />
        </div>
        <div className="w-40">
          <label className="text-nordic-tertiary text-[10px] uppercase tracking-widest font-sans block mb-2">Target Price ₹</label>
          <input
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            type="number"
            placeholder="Optional"
            className="w-full bg-nordic-bg border border-nordic-border focus:border-nordic-accent/50 rounded-xl px-4 py-2.5 text-sm text-nordic-primary font-sans outline-none transition-all"
          />
        </div>
        <button
          onClick={add}
          className="bg-nordic-accent text-[#07080a] font-bold px-6 py-3 rounded-xl text-xs uppercase tracking-wider hover:bg-[#ebd5b9] transition-all cursor-pointer shadow-lg shadow-nordic-accent/5"
        >
          Add Asset
        </button>
      </div>

      {/* Signal Grid */}
      {watchlist.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {watchlist.map((w) => (
            <div
              key={w.id}
              className="bg-nordic-panel border border-nordic-border rounded-2xl p-6 shadow-xl hover:border-white/10 transition-all duration-200 relative overflow-hidden group"
            >
              <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-nordic-primary font-bold font-sans text-base">{w.ticker}</p>
                  <p className="text-nordic-tertiary text-[10px] font-sans mt-1 leading-relaxed uppercase">
                    LTP: ₹{w.current_price} • 50-DMA: ₹{w.ma_50}
                    {w.target_price > 0 && ` • Target: ₹${w.target_price}`}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`px-3 py-1 rounded-full text-[9px] font-sans uppercase tracking-widest font-semibold ${signalColor(w.signal)}`}
                  >
                    {w.signal}
                  </span>
                  <button
                    onClick={() => removeWatchlist(w.id)}
                    className="text-nordic-tertiary hover:text-[#ff7875] text-base p-1 transition-colors cursor-pointer"
                    title="Remove"
                  >
                    ✕
                  </button>
                </div>
              </div>
              <p className="text-nordic-secondary text-xs mt-4 leading-relaxed font-sans">{w.rationale}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-nordic-panel border border-dashed border-nordic-border rounded-2xl p-12 text-center text-nordic-tertiary text-xs font-sans uppercase tracking-wider leading-relaxed">
          Add assets to track live technical moving average signals.
        </div>
      )}
    </div>
  );
}
