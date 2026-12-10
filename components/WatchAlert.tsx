"use client";

import { useEffect, useRef, useState } from "react";
import { WATCH_POLL_MS } from "@/lib/config";
import { evaluateSize, fetchReference, referenceIsStale } from "@/lib/engine";
import { pctToBps } from "@/lib/sizing";
import { signedPct, time, usd } from "@/lib/format";
import { saveWatch, type Watch } from "@/lib/watch";

export default function WatchAlert({ watch, onChange }: { watch: Watch | null; onChange: (w: Watch | null) => void }) {
  const [lastCheck, setLastCheck] = useState<{ at: string; note: string } | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    if (!watch || watch.triggeredAt) return;
    let cancelled = false;

    const tick = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        const ref = await fetchReference(watch.token);
        if (referenceIsStale(ref)) {
          if (!cancelled) setLastCheck({ at: new Date().toISOString(), note: "Reference price is stale. Not evaluating." });
          return;
        }
        const { rung } = await evaluateSize(watch.token, watch.budgetUsdc, ref.price, pctToBps(watch.maxPremiumPct));
        if (cancelled) return;
        const at = new Date().toISOString();
        if (rung.status === "no-quote") {
          setLastCheck({ at, note: `No quote: ${rung.reason}` });
        } else if (rung.qualifies) {
          const fired: Watch = { ...watch, triggeredAt: at, triggeredPremium: rung.premium };
          saveWatch(fired);
          onChange(fired);
        } else {
          setLastCheck({ at, note: `Full budget not yet within limit (premium ${signedPct(rung.premium)}).` });
        }
      } catch (e) {
        if (!cancelled) setLastCheck({ at: new Date().toISOString(), note: e instanceof Error ? e.message : "Check failed" });
      } finally {
        busy.current = false;
      }
    };

    tick();
    const id = setInterval(tick, WATCH_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watch?.createdAt, watch?.triggeredAt]);

  if (!watch) return null;

  return (
    <div className={`card ${watch.triggeredAt ? "border-emerald-400/60 bg-emerald-500/10" : ""}`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">{watch.triggeredAt ? "Alert fired" : "Watching"}</h2>
          <p className="text-sm text-slate-300">
            {watch.token}, {usd(watch.budgetUsdc, 0)} budget, max premium {watch.maxPremiumPct}%. Created {time(watch.createdAt)}.
          </p>
          {watch.triggeredAt ? (
            <p className="mt-1 text-sm text-emerald-300">
              The full budget qualified at {time(watch.triggeredAt)} with a premium of {signedPct(watch.triggeredPremium ?? 0)}. Refresh and execute.
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-400">
              Checks every {WATCH_POLL_MS / 1000}s while this page is open.
              {lastCheck && ` Last check ${time(lastCheck.at)}: ${lastCheck.note}`}
            </p>
          )}
        </div>
        <button
          className="btn"
          onClick={() => {
            saveWatch(null);
            onChange(null);
          }}
        >
          {watch.triggeredAt ? "Dismiss" : "Cancel"}
        </button>
      </div>
    </div>
  );
}
