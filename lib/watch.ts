export type Watch = {
  token: string;
  budgetUsdc: number;
  maxPremiumPct: number;
  createdAt: string;
  /** Set when the full budget qualified. */
  triggeredAt?: string;
  triggeredPremium?: number;
};

const KEY = "peglens.watch.v1";

export function loadWatch(): Watch | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Watch) : null;
  } catch {
    return null;
  }
}

export function saveWatch(w: Watch | null): void {
  if (typeof window === "undefined") return;
  if (w) window.localStorage.setItem(KEY, JSON.stringify(w));
  else window.localStorage.removeItem(KEY);
}
