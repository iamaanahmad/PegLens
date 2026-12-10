"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { PICKER_TOKENS, getToken } from "@/lib/tokens";
import { evaluateSize, fetchReference, fetchRisk, referenceIsStale, runSizing, type SizingResult } from "@/lib/engine";
import { pctToBps, type Rung } from "@/lib/sizing";
import { usMarketStatus } from "@/lib/market";
import { riskWarnings } from "@/lib/risk";
import { shares, signedPct, time, usd } from "@/lib/format";
import { loadWatch, saveWatch, type Watch } from "@/lib/watch";
import type { RiskData, RwaReference } from "@/lib/rwa-types";
import SizingLadder from "@/components/SizingLadder";
import RiskPanel from "@/components/RiskPanel";
import ReferencePanel from "@/components/ReferencePanel";
import WatchAlert from "@/components/WatchAlert";
import ExecutePanel from "@/components/ExecutePanel";

const WalletMultiButton = dynamic(() => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton), { ssr: false });

export default function Home() {
  const [token, setToken] = useState(PICKER_TOKENS[0].symbol);
  const [budgetStr, setBudgetStr] = useState("2000");
  const [limitStr, setLimitStr] = useState("0.5");
  const [reverse, setReverse] = useState(false);
  const [sizeStr, setSizeStr] = useState("1000");

  const [reference, setReference] = useState<RwaReference | null>(null);
  const [risk, setRisk] = useState<RiskData | null>(null);
  const [riskError, setRiskError] = useState<string | null>(null);
  const [result, setResult] = useState<SizingResult | null>(null);
  const [reverseRung, setReverseRung] = useState<{ rung: Rung; at: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [watch, setWatch] = useState<Watch | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => setWatch(loadWatch()), []);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  const market = useMemo(() => usMarketStatus(new Date(now)), [now]);
  const stale = reference ? referenceIsStale(reference, now) : false;

  const budget = Number(budgetStr);
  const limitPct = Number(limitStr);
  const size = Number(sizeStr);
  const inputError = (() => {
    if (!reverse && !(budget > 0)) return "Enter a budget above zero.";
    if (reverse && !(size > 0)) return "Enter a size above zero.";
    if (!(limitPct >= 0) || limitStr.trim() === "") return "Enter a premium limit of zero or more.";
    return null;
  })();

  function changeToken(t: string) {
    setToken(t);
    setReference(null);
    setRisk(null);
    setRiskError(null);
    setResult(null);
    setReverseRung(null);
    setError(null);
  }

  /** force=true is the Refresh action: refetch the reference and every quote. Otherwise a fresh cached reference is reused. */
  async function run(force: boolean) {
    if (inputError) return;
    setLoading(true);
    setError(null);
    try {
      const limitBps = pctToBps(limitPct);
      let ref = reference;
      if (!ref || force || referenceIsStale(ref)) ref = await fetchReference(token, force);
      setReference(ref);

      if (force || !risk) {
        fetchRisk(token)
          .then((r) => {
            setRisk(r);
            setRiskError(null);
          })
          .catch((e) => setRiskError(e instanceof Error ? e.message : "Risk data failed"));
      }

      if (reverse) {
        const { rung } = await evaluateSize(token, size, ref.price, limitBps);
        setReverseRung({ rung, at: new Date().toISOString() });
      } else {
        setResult(await runSizing({ token, budget, limitBps, reference: ref }));
      }
      setNow(Date.now());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  const limitBps = !inputError ? pctToBps(limitPct) : 0;
  const maxUsdc = result?.maxUsdc ?? 0;
  const warnSize = reverse ? size : maxUsdc || budget;
  const warnings = riskWarnings(risk, warnSize, now);
  const tokenInfo = getToken(token);

  function createAlert() {
    const w: Watch = { token, budgetUsdc: budget, maxPremiumPct: limitPct, createdAt: new Date().toISOString() };
    saveWatch(w);
    setWatch(w);
  }

  const reverseOk = reverseRung?.rung.status === "ok" ? reverseRung.rung : null;
  const executeSize = reverse ? (reverseOk?.qualifies ? size : 0) : maxUsdc;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4 border-b border-white/10 pb-6">
        <div className="max-w-xl">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">PegLens</h1>
          <p className="mt-2 text-balance text-slate-300">
            Find how much of your budget you can spend on a tokenized stock without breaking your premium limit.
          </p>
          <p className="mt-2 text-xs text-slate-500">Verified Jupiter quotes · CoinGecko RWA reference · Solana</p>
        </div>
        <div className="flex flex-col items-start gap-3 sm:items-end">
          <span
            role="status"
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${
              market.open ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-300" : "border-amber-400/25 bg-amber-500/10 text-amber-300"
            }`}
          >
            <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${market.open ? "bg-emerald-400" : "bg-amber-400"}`} />
            {market.label}
          </span>
          <WalletMultiButton />
        </div>
      </header>

      <section className="card" aria-labelledby="inputs-heading">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 id="inputs-heading" className="text-base font-semibold">
            Your order
          </h2>
          <div className="segmented" role="group" aria-label="Mode">
            <button type="button" aria-pressed={!reverse} onClick={() => setReverse(false)}>
              Max size
            </button>
            <button type="button" aria-pressed={reverse} onClick={() => setReverse(true)}>
              Check premium
            </button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label>
            <span className="label">Token</span>
            <select className="input mt-1" value={token} onChange={(e) => changeToken(e.target.value)}>
              {PICKER_TOKENS.map((t) => (
                <option key={t.symbol} value={t.symbol}>
                  {t.symbol} · {t.name}
                </option>
              ))}
            </select>
          </label>
          {reverse ? (
            <label>
              <span className="label">Size (USDC)</span>
              <input className="input mt-1" inputMode="decimal" value={sizeStr} onChange={(e) => setSizeStr(e.target.value)} />
            </label>
          ) : (
            <label>
              <span className="label">Budget (USDC)</span>
              <input className="input mt-1" inputMode="decimal" value={budgetStr} onChange={(e) => setBudgetStr(e.target.value)} />
            </label>
          )}
          <label>
            <span className="label">Max premium (%)</span>
            <input className="input mt-1" inputMode="decimal" value={limitStr} onChange={(e) => setLimitStr(e.target.value)} />
          </label>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button className="btn-primary" disabled={loading || !!inputError} onClick={() => run(false)}>
            {loading ? "Checking live quotes…" : reverse ? "Get premium" : "Find my max size"}
          </button>
          <button className="btn" disabled={loading || !!inputError} onClick={() => run(true)}>
            Refresh
          </button>
          {inputError && (
            <span role="alert" className="text-sm text-amber-400">
              {inputError}
            </span>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
            {error}
          </p>
        )}
        {loading && (
          <div className="mt-4 space-y-2" aria-hidden>
            <div className="skeleton h-4 w-2/3" />
            <div className="skeleton h-4 w-1/2" />
          </div>
        )}
      </section>

      {!reverse && result && (
        <section className="card fade-in border-emerald-400/30" aria-live="polite">
          {result.maxUsdc > 0 && result.maxRung ? (
            <>
              <p className="label">Max qualifying size at {limitPct}% premium</p>
              <p className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl text-emerald-300">
                {usd(result.maxUsdc, 0)} <span className="text-xl text-slate-300">≈ {shares(result.maxRung.sharesOut)} {token}</span>
              </p>
            </>
          ) : (
            <>
              <p className="label">Max qualifying size at {limitPct}% premium</p>
              <p className="mt-1 text-2xl font-semibold text-rose-300 sm:text-3xl">No size qualifies right now</p>
            </>
          )}
          <p className="mt-2 text-sm">
            {result.fullQualifies
              ? `Your full ${usd(result.budget, 0)} budget qualifies.`
              : `Your full ${usd(result.budget, 0)} budget does not qualify.`}
            {result.maxUsdc > 0 && !result.fullQualifies && " Max size verified with real Jupiter quotes, not interpolated."}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Computed {time(result.computedAt)} against reference {usd(result.referencePrice, 4)} (updated {time(result.referenceUpdatedAt)}). Slippage {result.slippageBps} bps.
          </p>
          {stale && <p className="mt-2 text-sm text-amber-400">Reference price is stale. This answer is marked stale. Refresh before trading.</p>}
          {warnings.length > 0 && (
            <ul className="mt-3 space-y-1">
              {warnings.map((w) => (
                <li key={w} className="alert-warn">
                  {w}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {reverse && reverseRung && (
        <section className="card fade-in border-emerald-400/30" aria-live="polite">
          {reverseRung.rung.status === "no-quote" ? (
            <p className="text-amber-400">No quote for {usd(size, 0)}: {reverseRung.rung.reason}</p>
          ) : (
            <>
              <p className="label">Premium at {usd(reverseRung.rung.sizeUsdc, 0)}</p>
              <p className={`mt-1 text-3xl font-semibold tracking-tight sm:text-4xl ${reverseRung.rung.qualifies ? "text-emerald-300" : "text-rose-300"}`}>
                {signedPct(reverseRung.rung.premium)}
              </p>
              <p className="mt-2 text-sm">
                {reverseRung.rung.qualifies ? "Within" : "Over"} your {limitPct}% limit. Effective price {usd(reverseRung.rung.effectivePrice, 4)} for {shares(reverseRung.rung.sharesOut)} {token}.
              </p>
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-4">
                <div><dt className="label">Reference</dt><dd>{usd(reverseRung.rung.cost.referencePrice, 4)}</dd></div>
                <div><dt className="label">Premium component</dt><dd>{usd(reverseRung.rung.cost.premiumComponent, 4)}</dd></div>
                <div><dt className="label">Price impact</dt><dd>{usd(reverseRung.rung.cost.priceImpactComponent, 4)}</dd></div>
                <div>
                  <dt className="label">Route fees</dt>
                  <dd>{reverseRung.rung.cost.feesComponent === null ? "not in USDC" : usd(reverseRung.rung.cost.feesComponent, 4)}</dd>
                </div>
              </dl>
              <p className="mt-2 text-sm">All-in cost per share: <strong>{usd(reverseRung.rung.cost.allInPerShare, 4)}</strong> (sum of the parts above).</p>
              <p className="mt-1 text-xs text-slate-400">Computed {time(reverseRung.at)}.</p>
              {stale && <p className="mt-2 text-sm text-amber-400">Reference price is stale. Refresh before trading.</p>}
              {warnings.length > 0 && (
                <ul className="mt-3 space-y-1">
                  {warnings.map((w) => (
                    <li key={w} className="alert-warn">{w}</li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      )}

      {!reverse && result && <SizingLadder rungs={result.rungs} maxRung={result.maxRung} stale={stale} />}

      {!reverse && result?.split && (
        <section className="card">
          <h2 className="text-lg font-semibold">Split plan</h2>
          <p className="mt-1">
            Buy <strong>{usd(result.split.nowUsdc, 0)}</strong> now within your limit.{" "}
            <strong>{usd(result.split.waitUsdc, 0)}</strong> waits on alert.
          </p>
          <button className="btn mt-3" onClick={createAlert} disabled={!!watch && !watch.triggeredAt}>
            {watch && !watch.triggeredAt ? "Alert active" : `Create alert for ${usd(result.budget, 0)}`}
          </button>
        </section>
      )}

      <WatchAlert watch={watch} onChange={setWatch} />

      {(result || reverseRung) && <RiskPanel risk={risk} error={riskError} warnings={warnings} />}

      <ReferencePanel reference={reference} market={market} stale={stale} />

      {(result || reverseRung) && (
        <ExecutePanel
          token={token}
          sizeUsdc={executeSize}
          budget={reverse ? size : budget}
          limitBps={limitBps}
          stale={stale}
        />
      )}

      <footer className="break-words border-t border-white/10 pb-8 pt-6 text-center text-xs leading-relaxed text-slate-500">
        PegLens flags and explains. It never trades for you. Data: CoinGecko API (RWA + onchain), Jupiter quotes. {tokenInfo ? `${tokenInfo.symbol} mint ${tokenInfo.mint}` : ""}
      </footer>
    </main>
  );
}
