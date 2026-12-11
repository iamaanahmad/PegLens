/** Client-side orchestration of the sizing engine: real quotes feed the pure functions in sizing.ts. */
import { LADDER_SIZES_USDC, SEARCH_RESOLUTION_USDC, STALE_RWA_SECONDS } from "./config";
import { fetchQuote, type RawQuote } from "./jupiter";
import { ageSeconds } from "./market";
import {
  buildLadder,
  evaluateQuote,
  findMaxQualifying,
  slippageFromLimit,
  splitPlan,
  type Rung,
  type RungOk,
  type SplitPlan,
} from "./sizing";
import type { RiskData, RwaReference } from "./rwa-types";

export async function fetchReference(token: string, force = false): Promise<RwaReference> {
  const res = await fetch(`/api/coingecko?kind=reference&token=${encodeURIComponent(token)}${force ? "&force=1" : ""}`, { cache: "no-store" });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `Reference price failed (${res.status})`);
  return body as RwaReference;
}

export async function fetchRisk(token: string): Promise<RiskData> {
  const res = await fetch(`/api/coingecko?kind=risk&token=${encodeURIComponent(token)}`, { cache: "no-store" });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `Risk data failed (${res.status})`);
  return body as RiskData;
}

export function referenceIsStale(ref: RwaReference, now = Date.now()): boolean {
  const age = ageSeconds(ref.lastUpdated, now);
  return age === null || age > STALE_RWA_SECONDS;
}

/** One size, one real quote, evaluated. A failed quote becomes a visible "no-quote" rung. */
export async function evaluateSize(
  token: string,
  sizeUsdc: number,
  referencePrice: number,
  limitBps: number,
  slippageBps = slippageFromLimit(limitBps),
): Promise<{ rung: Rung; raw?: RawQuote; fetchedAt?: string }> {
  try {
    const { quote, raw, fetchedAt } = await fetchQuote(token, sizeUsdc, slippageBps);
    return { rung: evaluateQuote(sizeUsdc, quote, referencePrice, limitBps), raw, fetchedAt };
  } catch (e) {
    return { rung: { status: "no-quote", sizeUsdc, reason: e instanceof Error ? e.message : "Quote failed" } };
  }
}

export type SizingResult = {
  token: string;
  budget: number;
  limitBps: number;
  slippageBps: number;
  rungs: Rung[];
  /** Largest size verified by a real quote. 0 when none qualifies. */
  maxUsdc: number;
  maxRung: RungOk | null;
  fullQualifies: boolean;
  split: SplitPlan | null;
  probes: number;
  referencePrice: number;
  referenceUpdatedAt: string;
  computedAt: string;
};

/** Ladder, then binary search between the last qualifying rung and the next one. */
export async function runSizing(args: {
  token: string;
  budget: number;
  limitBps: number;
  reference: RwaReference;
}): Promise<SizingResult> {
  const { token, budget, limitBps, reference } = args;
  const sizes = buildLadder(budget, LADDER_SIZES_USDC);
  const rungs = await Promise.all(sizes.map(async (s) => (await evaluateSize(token, s, reference.price, limitBps)).rung));

  let loIdx = -1;
  rungs.forEach((r, i) => {
    if (r.status === "ok" && r.qualifies) loIdx = i;
  });

  let maxUsdc = 0;
  let maxRung: RungOk | null = null;
  let probes = 0;

  if (loIdx === rungs.length - 1) {
    maxUsdc = sizes[loIdx];
    maxRung = rungs[loIdx] as RungOk;
  } else {
    const lo = loIdx >= 0 ? sizes[loIdx] : 0;
    const hi = sizes[loIdx + 1];
    const found = await findMaxQualifying({
      lo,
      hi,
      loRung: loIdx >= 0 ? (rungs[loIdx] as RungOk) : null,
      resolution: SEARCH_RESOLUTION_USDC,
      probe: async (s) => (await evaluateSize(token, s, reference.price, limitBps)).rung,
    });
    maxUsdc = found.maxUsdc;
    maxRung = found.verified;
    probes = found.probes;
  }

  return {
    token,
    budget,
    limitBps,
    slippageBps: slippageFromLimit(limitBps),
    rungs,
    maxUsdc,
    maxRung,
    fullQualifies: maxUsdc >= budget,
    split: splitPlan(budget, maxUsdc),
    probes,
    referencePrice: reference.price,
    referenceUpdatedAt: reference.lastUpdated,
    computedAt: new Date().toISOString(),
  };
}
