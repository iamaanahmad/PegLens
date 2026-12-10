/**
 * Pure sizing functions. No I/O.
 *
 * The yes/no decision "does this size qualify" is made in integer arithmetic (BigInt) on
 * smallest units. Floats are only used for display values.
 */

export const REF_SCALE = 100_000_000n; // reference prices are held as USD * 1e8

export type Quote = {
  /** USDC spent, smallest units. */
  inAmount: bigint;
  /** Tokens received, smallest units. */
  outAmount: bigint;
  /** Jupiter price impact as a ratio (0.01 = 1%). */
  priceImpactRatio: number;
  /** Sum of route fees denominated in USDC, smallest units. null when fees are in other mints. */
  feesUsdc: bigint | null;
};

export type Decimals = { usdc: number; token: number };
export const DEFAULT_DECIMALS: Decimals = { usdc: 6, token: 8 };

export type CostBreakdown = {
  referencePrice: number;
  /** Effective price minus reference, excluding price impact and fees (can be negative). */
  premiumComponent: number;
  priceImpactComponent: number;
  feesComponent: number | null;
  /** Equals the effective price: it already contains premium, impact and route fees. */
  allInPerShare: number;
};

export type RungOk = {
  status: "ok";
  sizeUsdc: number;
  sharesOut: number;
  effectivePrice: number;
  /** Ratio vs reference (0.005 = 0.5%). */
  premium: number;
  priceImpact: number;
  cost: CostBreakdown;
  qualifies: boolean;
  quote: Quote;
};

export type RungNoQuote = { status: "no-quote"; sizeUsdc: number; reason: string };
export type Rung = RungOk | RungNoQuote;

const pow10 = (n: number): bigint => 10n ** BigInt(n);

/** USD reference price to scaled integer. Rejects non-positive or non-finite input. */
export function toRefE8(price: number): bigint {
  if (!Number.isFinite(price) || price <= 0) throw new Error("Reference price must be a positive number");
  return BigInt(Math.round(price * 1e8));
}

/** Percent (0.5) to basis points (50). */
export function pctToBps(pct: number): number {
  if (!Number.isFinite(pct) || pct < 0) throw new Error("Premium limit must be zero or more");
  return Math.round(pct * 100);
}

/** USDC amount (whole or decimal) to smallest units. */
export function usdcToUnits(usdc: number, decimals = 6): bigint {
  if (!Number.isFinite(usdc) || usdc < 0) throw new Error("Amount must be zero or more");
  return BigInt(Math.round(usdc * 10 ** decimals));
}

/** effective price = USDC in / tokens out. Display float. */
export function effectivePrice(usdcIn: bigint, tokensOut: bigint, d: Decimals = DEFAULT_DECIMALS): number {
  if (tokensOut <= 0n) throw new Error("tokensOut must be positive");
  return Number(usdcIn) / 10 ** d.usdc / (Number(tokensOut) / 10 ** d.token);
}

/** premium = (effective - reference) / reference. Display float. */
export function premium(effective: number, reference: number): number {
  if (!(reference > 0)) throw new Error("reference must be positive");
  return (effective - reference) / reference;
}

/**
 * Exact qualification test: premium <= limit, in integers.
 *   eff = A / B,  A = usdcIn * 10^tokenDec,  B = tokensOut * 10^usdcDec
 *   (eff - ref) * 10000 <= limitBps * ref,  ref = R / 1e8
 *   =>  (A * 1e8 - R * B) * 10000 <= limitBps * R * B
 */
export function qualifies(
  usdcIn: bigint,
  tokensOut: bigint,
  refE8: bigint,
  limitBps: number,
  d: Decimals = DEFAULT_DECIMALS,
): boolean {
  if (tokensOut <= 0n || usdcIn <= 0n || refE8 <= 0n) return false;
  const A = usdcIn * pow10(d.token);
  const B = tokensOut * pow10(d.usdc);
  return (A * REF_SCALE - refE8 * B) * 10_000n <= BigInt(limitBps) * refE8 * B;
}

/** Splits the effective price into reference, premium, price impact and route fees. Components sum to the effective price. */
export function allInCost(
  q: Quote,
  reference: number,
  d: Decimals = DEFAULT_DECIMALS,
): CostBreakdown {
  const eff = effectivePrice(q.inAmount, q.outAmount, d);
  const shares = Number(q.outAmount) / 10 ** d.token;
  const impact = Math.max(0, q.priceImpactRatio) * reference;
  const fees = q.feesUsdc === null ? null : Number(q.feesUsdc) / 10 ** d.usdc / shares;
  const premiumComponent = eff - reference - impact - (fees ?? 0);
  return {
    referencePrice: reference,
    premiumComponent,
    priceImpactComponent: impact,
    feesComponent: fees,
    allInPerShare: eff,
  };
}

/** Evaluate one quote against the reference and limit. */
export function evaluateQuote(
  sizeUsdc: number,
  q: Quote,
  referencePrice: number,
  limitBps: number,
  d: Decimals = DEFAULT_DECIMALS,
): Rung {
  if (q.outAmount <= 0n) return { status: "no-quote", sizeUsdc, reason: "Quote returned zero tokens" };
  const refE8 = toRefE8(referencePrice);
  const eff = effectivePrice(q.inAmount, q.outAmount, d);
  return {
    status: "ok",
    sizeUsdc,
    sharesOut: Number(q.outAmount) / 10 ** d.token,
    effectivePrice: eff,
    premium: premium(eff, referencePrice),
    priceImpact: q.priceImpactRatio,
    cost: allInCost(q, referencePrice, d),
    qualifies: qualifies(q.inAmount, q.outAmount, refE8, limitBps, d),
    quote: q,
  };
}

/**
 * Ladder sizes for a budget. Standard rungs below the budget, then the budget itself.
 * Budget under the smallest rung gives a single rung: the budget.
 */
export function buildLadder(budget: number, sizes: number[]): number[] {
  if (!Number.isFinite(budget) || budget <= 0) return [];
  const below = [...new Set(sizes)].filter((s) => s < budget).sort((a, b) => a - b);
  return [...below, budget];
}

export type SearchResult = {
  /** Largest size verified by a real quote to qualify. 0 when none qualifies. */
  maxUsdc: number;
  /** The verifying rung for maxUsdc. null when maxUsdc is 0. */
  verified: RungOk | null;
  probes: number;
};

/**
 * Finds the largest qualifying size between `lo` (qualifies, or 0) and `hi` (does not qualify).
 * Every probe is a real quote via `probe`. A failed probe counts as not qualifying.
 * Assumes premium is non-decreasing with size, which holds for a single pool's price curve.
 */
export async function findMaxQualifying(args: {
  lo: number;
  hi: number;
  loRung: RungOk | null;
  probe: (sizeUsdc: number) => Promise<Rung>;
  resolution?: number;
  maxProbes?: number;
}): Promise<SearchResult> {
  const resolution = args.resolution ?? 1;
  const maxProbes = args.maxProbes ?? 16;
  let lo = args.lo;
  let hi = args.hi;
  let best = args.loRung;
  let probes = 0;
  while (hi - lo > resolution && probes < maxProbes) {
    const mid = Math.floor((lo + hi) / 2);
    if (mid <= lo || mid >= hi) break;
    const r = await args.probe(mid);
    probes++;
    if (r.status === "ok" && r.qualifies) {
      lo = mid;
      best = r;
    } else {
      hi = mid;
    }
  }
  return { maxUsdc: best ? lo : 0, verified: best, probes };
}

export type SplitPlan = {
  /** Spend now, within the limit. */
  nowUsdc: number;
  /** Remainder waiting on the alert. */
  waitUsdc: number;
};

/** Split plan when the full budget does not qualify. null when the whole budget qualifies. */
export function splitPlan(budget: number, maxQualifyingUsdc: number): SplitPlan | null {
  if (maxQualifyingUsdc >= budget) return null;
  const now = Math.max(0, maxQualifyingUsdc);
  return { nowUsdc: now, waitUsdc: budget - now };
}

/** Slippage in bps: the premium limit, clamped to a range that makes sense for a swap. */
export function slippageFromLimit(limitBps: number): number {
  return Math.min(500, Math.max(10, limitBps));
}
