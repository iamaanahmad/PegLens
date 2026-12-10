/** A reference price older than this is shown as stale and blocks execution. Documented in the README. */
export const STALE_RWA_SECONDS = 15 * 60;

/** A pool's last trade older than this raises a risk warning. */
export const STALE_TRADE_SECONDS = 60 * 60;

/** Server-side cache for the RWA reference. */
export const RWA_CACHE_MS = 30_000;

/** Alert polling interval. */
export const WATCH_POLL_MS = 30_000;

/** Ladder rungs in USDC. The budget is always the last rung. */
export const LADDER_SIZES_USDC = [100, 250, 500, 1000, 2000];

/** Binary search stops when the bracket is this narrow (USDC). */
export const SEARCH_RESOLUTION_USDC = 1;

/** Warn when requested size is more than this share of pool liquidity. */
export const THIN_POOL_RATIO = 0.02;
