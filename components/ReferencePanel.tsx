"use client";

import type { RwaReference } from "@/lib/rwa-types";
import type { MarketStatus } from "@/lib/market";
import { ageSeconds, formatAge } from "@/lib/market";
import { usd, time } from "@/lib/format";
import { STALE_RWA_SECONDS } from "@/lib/config";

export default function ReferencePanel({ reference, market, stale }: { reference: RwaReference | null; market: MarketStatus; stale: boolean }) {
  const age = reference ? ageSeconds(reference.lastUpdated) : null;
  return (
    <div className="card">
      <h2 className="mb-3 text-lg font-semibold">Reference panel</h2>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="label">Primary: CoinGecko RWA aggregated price</dt>
          <dd>
            {reference ? (
              <>
                <span className="text-base font-semibold">{usd(reference.price, 4)}</span>{" "}
                <span className={stale ? "text-amber-400" : "text-slate-400"}>
                  {stale ? "STALE, " : ""}
                  {formatAge(age)} ({time(reference.lastUpdated)})
                </span>
              </>
            ) : (
              <span className="text-slate-500">not loaded</span>
            )}
          </dd>
        </div>
        <div>
          <dt className="label">Secondary: underlying share price</dt>
          <dd className="text-slate-400">
            Not available from CoinGecko RWA endpoints. The underlying {market.open ? "market is open" : "market is closed"}: {market.label}.
          </dd>
        </div>
      </dl>
      <div className="mt-4 space-y-1 text-xs text-slate-400">
        <p>premium = (Jupiter execution price at that size - CoinGecko RWA reference price) / RWA reference price</p>
        <p>effective price = USDC in / tokens out, from the Jupiter quote</p>
        <p>
          RWA market data is the aggregated onchain tokenized market, not the underlying spot market. A price is shown as stale after {STALE_RWA_SECONDS / 60} minutes.
        </p>
        {reference && !reference.mintConfirmed && (
          <p className="text-amber-400">The Solana mint was not found in CoinGecko&apos;s token list for this RWA. Check the reference before trading.</p>
        )}
        {!market.open && (
          <p className="text-amber-400">The underlying is closed. The tokenized market still trades, so the premium is measured against the tokenized reference, not the last close.</p>
        )}
      </div>
    </div>
  );
}
