/** Shared types. Safe for client and server. */
export type RwaReference = {
  token: string;
  rwaId: string;
  price: number;
  lastUpdated: string;
  fetchedAt: string;
  cached: boolean;
  mintConfirmed: boolean;
};

export type RiskData = {
  token: string;
  liquidityUsd: number | null;
  poolAgeDays: number | null;
  poolCreatedAt: string | null;
  holderCount: number | null;
  top10HolderPct: number | null;
  lastTradeAt: string | null;
  volume24hUsd: number | null;
  fetchedAt: string;
  missing: string[];
};
