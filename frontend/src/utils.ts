export const inr = (n: number): string =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n || 0);

export const inrCompact = (n: number): string =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(n || 0);

export const pct = (n: number): string => `${n >= 0 ? "+" : ""}${(n || 0).toFixed(2)}%`;

export const pnlColor = (n: number): string =>
  n > 0 ? "text-terminal-green" : n < 0 ? "text-terminal-red" : "text-gray-400";

// Stable color palette for charts (sectors, etc.)
export const PALETTE = [
  "#f59e0b",
  "#22c55e",
  "#3b82f6",
  "#ec4899",
  "#8b5cf6",
  "#06b6d4",
  "#ef4444",
  "#84cc16",
  "#f97316",
  "#14b8a6",
  "#a855f7",
  "#eab308",
];
