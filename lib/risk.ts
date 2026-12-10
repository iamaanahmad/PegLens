import { STALE_TRADE_SECONDS, THIN_POOL_RATIO } from "./config";
import { ageSeconds } from "./market";
import type { RiskData } from "./rwa-types";

/** Warnings for a given requested size. A qualifying answer must always show these next to it. */
export function riskWarnings(risk: RiskData | null, sizeUsdc: number, now = Date.now()): string[] {
  if (!risk) return ["Risk data unavailable. Liquidity and last trade could not be checked."];
  const w: string[] = [];
  if (risk.liquidityUsd === null) {
    w.push("Pool liquidity unavailable from CoinGecko.");
  } else if (sizeUsdc > risk.liquidityUsd * THIN_POOL_RATIO) {
    w.push(
      `Thin pool: this size is ${((sizeUsdc / Math.max(risk.liquidityUsd, 1)) * 100).toFixed(1)}% of listed pool liquidity.`,
    );
  }
  const tradeAge = ageSeconds(risk.lastTradeAt, now);
  if (tradeAge === null) w.push("Last trade time unavailable.");
  else if (tradeAge > STALE_TRADE_SECONDS) w.push(`Stale pool: last trade was ${Math.round(tradeAge / 60)} minutes ago.`);
  if (risk.top10HolderPct !== null && risk.top10HolderPct > 80) {
    w.push(`High holder concentration: top 10 holders own ${risk.top10HolderPct.toFixed(0)}%.`);
  }
  return w;
}
