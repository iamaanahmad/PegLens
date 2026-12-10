"use client";

import type { RiskData } from "@/lib/rwa-types";
import { ageSeconds, formatAge } from "@/lib/market";
import { compactUsd, time } from "@/lib/format";

export default function RiskPanel({ risk, error, warnings }: { risk: RiskData | null; error: string | null; warnings: string[] }) {
  const na = <span className="text-slate-500">unavailable</span>;
  return (
    <div className="card">
      <h2 className="mb-3 text-lg font-semibold">Risk panel</h2>
      {error && <p className="mb-2 text-sm text-amber-400">Risk data failed: {error}</p>}
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="label">Pool liquidity</dt>
          <dd>{risk?.liquidityUsd != null ? compactUsd(risk.liquidityUsd) : na}</dd>
        </div>
        <div>
          <dt className="label">Pool age</dt>
          <dd>{risk?.poolAgeDays != null ? `${risk.poolAgeDays} days` : na}</dd>
        </div>
        <div>
          <dt className="label">Holders (top 10 share)</dt>
          <dd>
            {risk?.holderCount != null ? risk.holderCount.toLocaleString("en-US") : na}
            {risk?.top10HolderPct != null && <span className="text-slate-400"> ({risk.top10HolderPct.toFixed(0)}%)</span>}
          </dd>
        </div>
        <div>
          <dt className="label">Last trade</dt>
          <dd title={risk?.lastTradeAt ? time(risk.lastTradeAt) : undefined}>
            {risk?.lastTradeAt ? formatAge(ageSeconds(risk.lastTradeAt)) : na}
          </dd>
        </div>
      </dl>
      {warnings.length > 0 && (
        <ul className="mt-4 space-y-1">
          {warnings.map((w) => (
            <li key={w} className="alert-warn">
              {w}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-slate-400">Source: CoinGecko onchain data (Solana pools, token info, trades).</p>
    </div>
  );
}
