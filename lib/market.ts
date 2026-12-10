export type MarketStatus = {
  open: boolean;
  label: string;
};

/**
 * US equity regular session: Mon-Fri 09:30-16:00 America/New_York.
 * Exchange holidays are not modelled; on a holiday this reports "open" while the underlying is closed.
 */
export function usMarketStatus(now: Date = new Date()): MarketStatus {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekday = get("weekday");
  const minutes = (Number(get("hour")) % 24) * 60 + Number(get("minute"));
  const isWeekday = !["Sat", "Sun"].includes(weekday);
  const open = isWeekday && minutes >= 9 * 60 + 30 && minutes < 16 * 60;
  if (open) return { open, label: "US market open" };
  return {
    open,
    label: isWeekday ? "US market closed (outside regular hours)" : "US market closed (weekend)",
  };
}

export function ageSeconds(iso: string | null | undefined, now: number = Date.now()): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.round((now - t) / 1000));
}

export function formatAge(seconds: number | null): string {
  if (seconds === null) return "unknown age";
  if (seconds < 60) return `${seconds}s old`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m old`;
  if (seconds < 86400) return `${(seconds / 3600).toFixed(1)}h old`;
  return `${(seconds / 86400).toFixed(1)}d old`;
}
