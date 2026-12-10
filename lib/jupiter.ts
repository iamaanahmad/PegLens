import { USDC_MINT, USDC_DECIMALS } from "./tokens";
import { usdcToUnits, type Quote } from "./sizing";

type RoutePlanStep = { swapInfo?: { feeAmount?: string; feeMint?: string } };
export type RawQuote = {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold?: string;
  priceImpactPct?: string;
  slippageBps?: number;
  routePlan?: RoutePlanStep[];
};

export class QuoteError extends Error {}

/** Parse a Jupiter quote. Throws QuoteError on anything that cannot be trusted as a number. */
export function parseQuote(raw: RawQuote): Quote {
  if (!raw || typeof raw.inAmount !== "string" || typeof raw.outAmount !== "string") {
    throw new QuoteError("Malformed quote response");
  }
  const inAmount = BigInt(raw.inAmount);
  const outAmount = BigInt(raw.outAmount);
  if (outAmount <= 0n) throw new QuoteError("Quote returned zero tokens");
  const impact = Number(raw.priceImpactPct ?? "0");
  if (!Number.isFinite(impact)) throw new QuoteError("Quote had an invalid price impact");

  let feesUsdc: bigint | null = 0n;
  for (const step of raw.routePlan ?? []) {
    const fee = BigInt(step.swapInfo?.feeAmount ?? "0");
    if (fee === 0n) continue;
    if (step.swapInfo?.feeMint === USDC_MINT) feesUsdc += fee;
    else feesUsdc = null;
    if (feesUsdc === null) break;
  }
  return { inAmount, outAmount, priceImpactRatio: impact, feesUsdc };
}

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

/** Fetch and parse a quote through the server proxy. One retry on 429. Throws QuoteError with the reason. */
export async function fetchQuote(
  token: string,
  sizeUsdc: number,
  slippageBps: number,
): Promise<{ quote: Quote; raw: RawQuote; fetchedAt: string }> {
  const units = usdcToUnits(sizeUsdc, USDC_DECIMALS).toString();
  const url = `/api/jupiter?token=${encodeURIComponent(token)}&usdcUnits=${units}&slippageBps=${slippageBps}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { cache: "no-store" });
    } catch {
      throw new QuoteError("Network error reaching the quote service");
    }
    if (res.status === 429 && attempt === 0) {
      await sleep(1200);
      continue;
    }
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.quote) throw new QuoteError(body?.error ?? `Quote failed (${res.status})`);
    return { quote: parseQuote(body.quote), raw: body.quote as RawQuote, fetchedAt: body.fetchedAt };
  }
  throw new QuoteError("Quote service is rate limited");
}

export async function buildSwapTransaction(raw: RawQuote, userPublicKey: string): Promise<string> {
  const res = await fetch("/api/jupiter", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ quoteResponse: raw, userPublicKey }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.swapTransaction) throw new Error(body?.error ?? `Could not build swap (${res.status})`);
  return body.swapTransaction as string;
}
