export const usd = (n: number, digits = 2) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits });

export const pct = (ratio: number, digits = 3) => `${(ratio * 100).toFixed(digits)}%`;

export const signedPct = (ratio: number, digits = 3) => `${ratio >= 0 ? "+" : ""}${(ratio * 100).toFixed(digits)}%`;

export const shares = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 6 });

export const time = (iso: string) => new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "medium" });

export const compactUsd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
