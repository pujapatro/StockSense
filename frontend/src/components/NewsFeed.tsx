import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useStore } from "../store/store";
import type { NewsItem } from "../types";

const SPECIAL_SLUGS: Record<string, string> = {
  "DIXON.NS": "stocks/dixon-technologies-india-ltd",
  "BBOX.NS": "stocks/black-box-ltd",
  "PARAS.NS": "stocks/paras-defence-and-space-technologies-ltd",
  "SILVERBEES.NS": "etfs/nippon-india-etf-nifty-private-bank-bees",
};

const getGrowwUrl = (ticker: string, companyName: string) => {
  const cleanTicker = ticker.toUpperCase().trim();
  if (SPECIAL_SLUGS[cleanTicker]) {
    return `https://groww.in/${SPECIAL_SLUGS[cleanTicker]}`;
  }

  // Dynamic heuristic slugification
  let slug = companyName
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

  const isEtf = ticker.includes("BEES") || ticker.includes("ETF") || slug.includes("etf");
  if (isEtf) {
    return `https://groww.in/etfs/${slug}`;
  }

  if (!slug.endsWith("-ltd") && !slug.endsWith("-limited")) {
    slug = `${slug}-ltd`;
  }
  return `https://groww.in/stocks/${slug}`;
};

export default function NewsFeed() {
  const { holdings, loadDashboard } = useStore();
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setErr(null);
    api
      .getNews()
      .then(setNews)
      .catch((e) => setErr(e?.response?.data?.detail || "Failed to load news."))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDashboard();
    load();
  }, [loadDashboard]);

  const getMatchingHoldings = (item: NewsItem) => {
    if (!holdings || holdings.length === 0) return [];

    const titleLower = item.title.toLowerCase();
    const summaryLower = (item.summary || "").toLowerCase();

    return holdings.filter((h) => {
      // Ticker match
      const tickerClean = h.ticker.split(".")[0].toLowerCase();
      if (tickerClean.length >= 3) {
        const regex = new RegExp(`\\b${tickerClean}\\b`, "i");
        if (regex.test(titleLower) || regex.test(summaryLower)) {
          return true;
        }
      }

      // Name match (strip common suffixes)
      const nameClean = h.company_name
        .toLowerCase()
        .replace(/\b(limited|ltd|technologies|systems|defence|consumer|industrials|industries|etf|gold|bees)\b/gi, "")
        .trim();

      if (nameClean.length >= 3) {
        if (titleLower.includes(nameClean) || summaryLower.includes(nameClean)) {
          return true;
        }
      }
      return false;
    });
  };

  const holdingsNews: { item: NewsItem; matches: typeof holdings }[] = [];
  const otherNews: NewsItem[] = [];

  news.forEach((item) => {
    const matches = getMatchingHoldings(item);
    if (matches.length > 0) {
      holdingsNews.push({ item, matches });
    } else {
      otherNews.push(item);
    }
  });

  return (
    <div className="space-y-8 select-none animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4 border-b border-nordic-border pb-6">
        <div>
          <h2 className="text-nordic-primary text-2xl font-bold tracking-tight">Market News</h2>
          <p className="text-nordic-tertiary text-xs font-sans uppercase mt-1">Live headlines from Indian market sources</p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="bg-[#0d0f12] border border-nordic-border text-nordic-primary px-4 py-2 rounded-xl text-xs uppercase tracking-wider hover:bg-nordic-primary/[0.02] transition-colors disabled:opacity-40 font-sans cursor-pointer"
        >
          {loading ? "…" : "↻ Refresh"}
        </button>
      </div>

      {err && <p className="text-nordic-red text-xs font-sans">{err}</p>}

      {loading ? (
        <div className="text-nordic-tertiary text-xs font-sans uppercase tracking-widest animate-pulse">Loading headlines…</div>
      ) : news.length === 0 ? (
        <div className="bg-nordic-panel border border-dashed border-nordic-border rounded-2xl p-16 text-center text-nordic-tertiary text-xs font-sans uppercase tracking-wider shadow-xl">
          No news available right now.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Holdings News Section */}
          <div className="space-y-4 lg:col-span-2">
            <div className="flex items-center justify-between border-b border-nordic-border pb-3">
              <h3 className="text-nordic-primary font-semibold text-sm tracking-tight flex items-center gap-2.5">
                <span>✦ Portfolio Mentions</span>
                <span className="bg-nordic-accent/10 text-nordic-accent text-[10px] font-sans px-2.5 py-0.5 rounded-full border border-nordic-accent/10">
                  {holdingsNews.length}
                </span>
              </h3>
            </div>

            {holdingsNews.length === 0 ? (
              <div className="bg-nordic-panel/40 border border-dashed border-nordic-border rounded-2xl p-12 text-center text-nordic-tertiary text-xs font-sans uppercase tracking-wider leading-relaxed">
                No news matching your active holdings.
              </div>
            ) : (
              <div className="space-y-4 max-h-[calc(100vh-18rem)] overflow-y-auto pr-1">
                {holdingsNews.map(({ item, matches }, i) => (
                  <div
                    key={i}
                    className="bg-nordic-panel border border-nordic-border rounded-2xl p-5 hover:border-nordic-accent/20 hover:bg-nordic-panel/80 transition-all duration-200 shadow-xl relative overflow-hidden group"
                  >
                    <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />
                    
                    {/* Mentions / Groww Links on Top */}
                    <div className="flex flex-wrap gap-2 mb-3.5 pb-2.5 border-b border-nordic-border/50">
                      {matches.map((h) => (
                        <a
                          key={h.id}
                          href={getGrowwUrl(h.ticker, h.company_name)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="bg-nordic-accent/5 border border-nordic-accent/15 hover:bg-nordic-accent/10 text-nordic-accent text-[9px] font-sans px-2.5 py-1 rounded-full uppercase tracking-wider font-semibold transition-colors flex items-center gap-1.5"
                        >
                          <span>◈ {h.company_name}</span>
                          <span className="text-[8px] text-nordic-tertiary font-normal">({h.ticker.replace(".NS", "")})</span>
                        </a>
                      ))}
                    </div>

                    {/* Article Title Link */}
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-start justify-between gap-4 select-text"
                    >
                      <h4 className="text-nordic-primary font-medium text-sm leading-relaxed group-hover:text-nordic-accent transition-colors">
                        {item.title}
                      </h4>
                      <span className="text-nordic-accent text-sm shrink-0 font-light group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform">
                        ↗
                      </span>
                    </a>

                    {item.summary && <p className="text-nordic-secondary text-xs mt-2.5 leading-relaxed line-clamp-3 select-text font-light">{item.summary}</p>}

                    <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-nordic-border/50 text-[9px] text-nordic-tertiary font-sans uppercase tracking-wider">
                      <span className="text-nordic-accent/70 font-bold">{item.source}</span>
                      {item.published && <span>{item.published}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* All Other News Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-nordic-border pb-3">
              <h3 className="text-nordic-primary font-semibold text-sm tracking-tight flex items-center gap-2.5">
                <span>📰 Market Overview</span>
                <span className="bg-nordic-primary/[0.03] text-nordic-secondary border border-nordic-border text-[10px] font-sans px-2.5 py-0.5 rounded-full">
                  {otherNews.length}
                </span>
              </h3>
            </div>

            {otherNews.length === 0 ? (
              <div className="bg-nordic-panel/40 border border-dashed border-nordic-border rounded-2xl p-12 text-center text-nordic-tertiary text-xs font-sans uppercase tracking-wider leading-relaxed">
                No general market news.
              </div>
            ) : (
              <div className="space-y-4 max-h-[calc(100vh-18rem)] overflow-y-auto pr-1">
                {otherNews.map((item, i) => (
                  <div
                    key={i}
                    className="bg-nordic-panel border border-nordic-border rounded-2xl p-5 hover:border-white/10 hover:bg-nordic-panel/80 transition-all duration-200 shadow-xl relative overflow-hidden group"
                  >
                    <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />
                    
                    {/* Article Title Link */}
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-start justify-between gap-4 select-text"
                    >
                      <h4 className="text-nordic-primary font-medium text-xs leading-relaxed group-hover:text-nordic-primary transition-colors">
                        {item.title}
                      </h4>
                      <span className="text-nordic-tertiary text-xs shrink-0 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform">
                        ↗
                      </span>
                    </a>

                    {item.summary && <p className="text-nordic-secondary text-[11px] mt-2 leading-relaxed line-clamp-3 select-text font-light">{item.summary}</p>}

                    <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-nordic-border/30 text-[9px] text-nordic-tertiary font-sans uppercase tracking-wider">
                      <span className="text-nordic-secondary">{item.source}</span>
                      {item.published && <span>{item.published}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
