/**
 * CoinGecko RWA and onchain reads. SERVER ONLY: uses the API key.
 * Every price carries the timestamp CoinGecko reported.
 */
import "server-only";
import { RWA_CACHE_MS } from "./config";
import { getToken, type TokenInfo } from "./tokens";

const BASE = process.env.COINGECKO_API_BASE ?? "https://pro-api.coingecko.com/api/v3";

import type { RiskData, RwaReference } from "./rwa-types";

export class UpstreamError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

async function cg<T>(path: string): Promise<T> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new UpstreamError("COINGECKO_API_KEY is not set on the server", 503);
  const isPro = BASE.includes("pro-api");
  const res = await fetch(`${BASE}${path}`, {
    headers: { accept: "application/json", [isPro ? "x-cg-pro-api-key" : "x-cg-demo-api-key"]: key },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new UpstreamError(`CoinGecko ${res.status} for ${path.split("?")[0]}: ${body.slice(0, 160)}`, res.status === 429 ? 429 : 502);
  }
  return (await res.json()) as T;
}

// ---- RWA id resolution (by underlying symbol, confirmed by Solana mint) ----

type RwaListItem = { id: string; symbol: string; name: string; asset_type?: string };
const rwaIdCache = new Map<string, string>();

async function resolveRwaId(t: TokenInfo): Promise<string> {
  const hit = rwaIdCache.get(t.symbol);
  if (hit) return hit;
  const list = await cg<RwaListItem[] | { data: RwaListItem[] }>("/rwas/list");
  const items = Array.isArray(list) ? list : list.data;
  const matches = items.filter((i) => i.symbol?.toLowerCase() === t.underlying.toLowerCase());
  if (matches.length === 0) throw new UpstreamError(`No CoinGecko RWA entry found for ${t.underlying}`, 404);
  // Prefer the candidate whose token list contains our Solana mint.
  for (const m of matches) {
    const d = await fetchRwa(m.id);
    if (hasMint(d, t.mint)) {
      rwaIdCache.set(t.symbol, m.id);
      return m.id;
    }
  }
  const id = matches[0].id;
  rwaIdCache.set(t.symbol, id);
  return id;
}

type RwaDetail = {
  id: string;
  last_updated?: string;
  tokens?: { platforms?: Record<string, string> }[];
  tokenized_market_data?: { current_price: number | null; last_updated?: string };
};

function fetchRwa(id: string) {
  return cg<RwaDetail>(`/rwas/${encodeURIComponent(id)}?tokens=true&tokenized_market_data=true`);
}

function hasMint(d: RwaDetail, mint: string): boolean {
  return (d.tokens ?? []).some((tk) => Object.values(tk.platforms ?? {}).some((a) => a === mint));
}

// ---- Reference price with 30 s server cache ----

const refCache = new Map<string, { at: number; value: RwaReference }>();

export async function getRwaReference(symbol: string, force = false): Promise<RwaReference> {
  const token = getToken(symbol);
  if (!token) throw new UpstreamError(`Unknown or unverified token: ${symbol}`, 400);
  const cached = refCache.get(symbol);
  if (!force && cached && Date.now() - cached.at < RWA_CACHE_MS) {
    return { ...cached.value, cached: true };
  }
  const id = await resolveRwaId(token);
  const d = await fetchRwa(id);
  const price = d.tokenized_market_data?.current_price;
  if (price == null || !(price > 0)) throw new UpstreamError(`CoinGecko returned no tokenized price for ${id}`, 502);
  const lastUpdated = d.tokenized_market_data?.last_updated ?? d.last_updated;
  if (!lastUpdated) throw new UpstreamError(`CoinGecko returned no timestamp for ${id}`, 502);
  const value: RwaReference = {
    token: symbol,
    rwaId: id,
    price,
    lastUpdated,
    fetchedAt: new Date().toISOString(),
    cached: false,
    mintConfirmed: hasMint(d, token.mint),
  };
  refCache.set(symbol, { at: Date.now(), value });
  return value;
}

// ---- Onchain risk data ----

type Pools = {
  data?: {
    id: string;
    attributes: {
      address?: string;
      reserve_in_usd?: string | null;
      pool_created_at?: string | null;
      volume_usd?: { h24?: string | null };
    };
  }[];
};
type TokenInfoResp = {
  data?: { attributes?: { holders?: { count?: number | null; distribution_percentage?: { top_10?: string | null } } | null } };
};
type Trades = { data?: { attributes?: { block_timestamp?: string } }[] };

const num = (v: string | number | null | undefined): number | null => {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export async function getRisk(symbol: string): Promise<RiskData> {
  const token = getToken(symbol);
  if (!token) throw new UpstreamError(`Unknown or unverified token: ${symbol}`, 400);
  const missing: string[] = [];
  const net = "/onchain/networks/solana";

  const [pools, info] = await Promise.all([
    cg<Pools>(`${net}/tokens/${token.mint}/pools?page=1&sort=h24_volume_usd_liquidity_desc`),
    cg<TokenInfoResp>(`${net}/tokens/${token.mint}/info`).catch(() => null),
  ]);

  const list = pools.data ?? [];
  const liquidityUsd = list.length ? list.reduce((s, p) => s + (num(p.attributes.reserve_in_usd) ?? 0), 0) : null;
  if (liquidityUsd === null) missing.push("liquidity");

  const volume24hUsd = list.length ? list.reduce((s, p) => s + (num(p.attributes.volume_usd?.h24) ?? 0), 0) : null;

  // Pool age: oldest pool among the listed ones. Last trade: from the deepest pool.
  const created = list.map((p) => p.attributes.pool_created_at).filter((x): x is string => !!x).sort();
  const poolCreatedAt = created[0] ?? null;
  const poolAgeDays = poolCreatedAt ? Math.floor((Date.now() - Date.parse(poolCreatedAt)) / 86_400_000) : null;
  if (poolAgeDays === null) missing.push("pool age");

  let lastTradeAt: string | null = null;
  const top = list[0]?.attributes.address;
  if (top) {
    const trades = await cg<Trades>(`${net}/pools/${top}/trades`).catch(() => null);
    lastTradeAt = trades?.data?.[0]?.attributes?.block_timestamp ?? null;
  }
  if (!lastTradeAt) missing.push("last trade");

  const holders = info?.data?.attributes?.holders;
  const holderCount = holders?.count ?? null;
  const top10HolderPct = num(holders?.distribution_percentage?.top_10);
  if (holderCount === null) missing.push("holder count");
  if (top10HolderPct === null) missing.push("holder concentration");

  return {
    token: symbol,
    liquidityUsd,
    poolAgeDays,
    poolCreatedAt,
    holderCount,
    top10HolderPct,
    lastTradeAt,
    volume24hUsd,
    fetchedAt: new Date().toISOString(),
    missing,
  };
}
