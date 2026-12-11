"use client";

import type { Rung, RungOk } from "@/lib/sizing";
import { pct, signedPct, usd } from "@/lib/format";

export default function SizingLadder({ rungs, maxRung, stale }: { rungs: Rung[]; maxRung: RungOk | null; stale: boolean }) {
  const rows: Rung[] = [...rungs];
  const maxIsRung = maxRung && rungs.some((r) => r.sizeUsdc === maxRung.sizeUsdc);
  if (maxRung && !maxIsRung) {
    rows.push(maxRung);
    rows.sort((a, b) => a.sizeUsdc - b.sizeUsdc);
  }
  return (
    <div className="card overflow-x-auto">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">Sizing ladder</h2>
        {stale && <span className="text-xs text-amber-400">Reference is stale. Sizing marked stale.</span>}
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="label text-left">
            <th className="py-2">Size (USDC)</th>
            <th className="hidden sm:table-cell">Effective price</th>
            <th>Premium</th>
            <th className="hidden sm:table-cell">Price impact</th>
            <th>Qualifies</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const isMax = maxRung && r.status === "ok" && r.sizeUsdc === maxRung.sizeUsdc;
            const base = `border-t border-white/5 ${isMax ? "bg-emerald-500/10" : ""}`;
            if (r.status === "no-quote") {
              return (
                <tr key={r.sizeUsdc} className={base}>
                  <td className="py-2 font-medium">{usd(r.sizeUsdc, 0)}</td>
                  <td colSpan={3} className="text-amber-400">No quote: {r.reason}</td>
                  <td className="text-slate-400">n/a</td>
                </tr>
              );
            }
            return (
              <tr key={r.sizeUsdc} className={base}>
                <td className="py-2 font-medium">
                  {usd(r.sizeUsdc, 0)}
                  {isMax && <span className="ml-2 rounded bg-emerald-500/20 px-1.5 text-xs text-emerald-300">max</span>}
                </td>
                <td className="hidden sm:table-cell">{usd(r.effectivePrice, 4)}</td>
                <td>{signedPct(r.premium)}</td>
                <td className="hidden sm:table-cell">{pct(r.priceImpact, 4)}</td>
                <td className={r.qualifies ? "text-emerald-400" : "text-rose-400"}>{r.qualifies ? "Yes" : "No"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-slate-400">
        Effective price = USDC in / tokens out, from the Jupiter quote. It already includes price impact and route fees. Network fees are not included. Each size is a separate live Jupiter quote and can take a different route, so prices can vary slightly between sizes and a larger size can occasionally price better.
      </p>
    </div>
  );
}
