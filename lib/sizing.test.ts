import { describe, expect, it } from "vitest";
import {
  allInCost,
  buildLadder,
  effectivePrice,
  evaluateQuote,
  findMaxQualifying,
  pctToBps,
  premium,
  qualifies,
  splitPlan,
  toRefE8,
  usdcToUnits,
  type Quote,
  type Rung,
  type RungOk,
} from "./sizing";

const ref = 500; // USD
const refE8 = toRefE8(ref);

/** Build a quote that buys `usdc` dollars at exactly `price`. */
function quoteAt(usdc: number, price: number, impact = 0): Quote {
  const inAmount = usdcToUnits(usdc);
  const outAmount = BigInt(Math.round((usdc / price) * 1e8));
  return { inAmount, outAmount, priceImpactRatio: impact, feesUsdc: null };
}

describe("effective price and premium", () => {
  it("effective price = USDC in / tokens out", () => {
    expect(effectivePrice(usdcToUnits(1000), BigInt(2 * 1e8))).toBeCloseTo(500, 8);
  });
  it("premium = (effective - reference) / reference", () => {
    expect(premium(502.5, 500)).toBeCloseTo(0.005, 10);
    expect(premium(495, 500)).toBeCloseTo(-0.01, 10);
  });
});

describe("qualifies (integer math)", () => {
  it("premium exactly at the limit qualifies", () => {
    // 0.5% over 500 = 502.5. 10 shares cost 5025 USDC.
    expect(qualifies(usdcToUnits(5025), BigInt(10 * 1e8), refE8, 50)).toBe(true);
  });
  it("one basis point over the limit does not qualify", () => {
    // 0.51% over 500 = 502.55 -> 10 shares cost 5025.5
    expect(qualifies(usdcToUnits(5025.5), BigInt(10 * 1e8), refE8, 50)).toBe(false);
  });
  it("discount to reference qualifies", () => {
    expect(qualifies(usdcToUnits(4900), BigInt(10 * 1e8), refE8, 50)).toBe(true);
  });
  it("0% limit: only at or below reference", () => {
    expect(qualifies(usdcToUnits(5000), BigInt(10 * 1e8), refE8, 0)).toBe(true);
    expect(qualifies(usdcToUnits(5000.01), BigInt(10 * 1e8), refE8, 0)).toBe(false);
  });
  it("zero output never qualifies and does not divide by zero", () => {
    expect(qualifies(usdcToUnits(100), 0n, refE8, 50)).toBe(false);
  });
});

describe("evaluateQuote", () => {
  it("a failed (zero-output) quote is no-quote, never a zero premium", () => {
    const r = evaluateQuote(100, { inAmount: 100_000_000n, outAmount: 0n, priceImpactRatio: 0, feesUsdc: null }, ref, 50);
    expect(r.status).toBe("no-quote");
    expect("premium" in r).toBe(false);
  });
  it("reports premium and qualification", () => {
    const r = evaluateQuote(1000, quoteAt(1000, 502), ref, 50) as RungOk;
    expect(r.status).toBe("ok");
    expect(r.premium).toBeCloseTo(0.004, 6);
    expect(r.qualifies).toBe(true);
  });
  it("0% limit does not crash", () => {
    const r = evaluateQuote(1000, quoteAt(1000, 502), ref, 0) as RungOk;
    expect(r.qualifies).toBe(false);
  });
});

describe("allInCost", () => {
  it("components sum to the effective price", () => {
    const q: Quote = { ...quoteAt(1000, 503), priceImpactRatio: 0.001, feesUsdc: usdcToUnits(0.5) };
    const c = allInCost(q, ref);
    const sum = c.referencePrice + c.premiumComponent + c.priceImpactComponent + (c.feesComponent ?? 0);
    expect(sum).toBeCloseTo(c.allInPerShare, 8);
    expect(c.priceImpactComponent).toBeCloseTo(0.5, 8);
  });
  it("fees unknown stays null instead of zero", () => {
    expect(allInCost(quoteAt(1000, 503), ref).feesComponent).toBeNull();
  });
});

describe("buildLadder", () => {
  const sizes = [100, 250, 500, 1000, 2000];
  it("ends with the budget", () => {
    expect(buildLadder(2000, sizes)).toEqual([100, 250, 500, 1000, 2000]);
    expect(buildLadder(1500, sizes)).toEqual([100, 250, 500, 1000, 1500]);
  });
  it("budget under the smallest rung is a single rung", () => {
    expect(buildLadder(60, sizes)).toEqual([60]);
    expect(buildLadder(100, sizes)).toEqual([100]);
  });
  it("invalid budget gives an empty ladder", () => {
    expect(buildLadder(0, sizes)).toEqual([]);
    expect(buildLadder(NaN, sizes)).toEqual([]);
  });
});

describe("findMaxQualifying", () => {
  // Linear price curve: price = 500 * (1 + size * 0.0000025). 0.5% limit => size <= 2000.
  const curve = (limitBps: number) => async (size: number): Promise<Rung> =>
    evaluateQuote(size, quoteAt(size, 500 * (1 + size * 0.0000025)), ref, limitBps);

  it("finds the boundary within resolution and verifies it with a quote", async () => {
    const probe = curve(25); // 0.25% => boundary 1000
    const lo = (await probe(500)) as RungOk;
    const res = await findMaxQualifying({ lo: 500, hi: 2000, loRung: lo, probe });
    expect(res.maxUsdc).toBeGreaterThanOrEqual(999);
    expect(res.maxUsdc).toBeLessThanOrEqual(1000);
    expect(res.verified?.qualifies).toBe(true);
    expect(res.verified?.sizeUsdc).toBe(res.maxUsdc);
  });

  it("returns 0 when nothing qualifies", async () => {
    const probe = async (size: number) => evaluateQuote(size, quoteAt(size, 600), ref, 50);
    const res = await findMaxQualifying({ lo: 0, hi: 100, loRung: null, probe });
    expect(res.maxUsdc).toBe(0);
    expect(res.verified).toBeNull();
  });

  it("treats a failed probe as not qualifying", async () => {
    const probe = async (size: number): Promise<Rung> =>
      size > 300 ? { status: "no-quote", sizeUsdc: size, reason: "no route" } : evaluateQuote(size, quoteAt(size, 500), ref, 50);
    const lo = (await probe(100)) as RungOk;
    const res = await findMaxQualifying({ lo: 100, hi: 1000, loRung: lo, probe });
    expect(res.maxUsdc).toBeLessThanOrEqual(300);
    expect(res.maxUsdc).toBeGreaterThanOrEqual(299);
  });

  it("terminates quickly", async () => {
    const probe = curve(25);
    const lo = (await probe(500)) as RungOk;
    const res = await findMaxQualifying({ lo: 500, hi: 2000, loRung: lo, probe });
    expect(res.probes).toBeLessThanOrEqual(12);
  });
});

describe("splitPlan and pctToBps", () => {
  it("no split when the whole budget qualifies", () => {
    expect(splitPlan(2000, 2000)).toBeNull();
  });
  it("splits now / wait", () => {
    expect(splitPlan(2000, 1240)).toEqual({ nowUsdc: 1240, waitUsdc: 760 });
    expect(splitPlan(2000, 0)).toEqual({ nowUsdc: 0, waitUsdc: 2000 });
  });
  it("percent to bps", () => {
    expect(pctToBps(0.5)).toBe(50);
    expect(pctToBps(0.1)).toBe(10);
    expect(pctToBps(0)).toBe(0);
    expect(() => pctToBps(-1)).toThrow();
  });
});
