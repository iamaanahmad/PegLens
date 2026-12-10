import { NextRequest, NextResponse } from "next/server";
import { getToken, PICKER_TOKENS, USDC_MINT } from "@/lib/tokens";

export const dynamic = "force-dynamic";

// quote-api.jup.ag/v6 was retired. The keyless lite host is the default; set JUPITER_API_BASE + JUPITER_API_KEY to use api.jup.ag.
const BASE = process.env.JUPITER_API_BASE ?? "https://lite-api.jup.ag/swap/v1";

function headers(): Record<string, string> {
  const h: Record<string, string> = { accept: "application/json" };
  if (process.env.JUPITER_API_KEY) h["x-api-key"] = process.env.JUPITER_API_KEY;
  return h;
}

/** GET /api/jupiter?token=SPYx&usdcUnits=100000000&slippageBps=50 : USDC -> token quote. Only verified tokens are quoted. */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const token = getToken(p.get("token") ?? "");
  const usdcUnits = p.get("usdcUnits") ?? "";
  const slippageBps = Number(p.get("slippageBps") ?? "50");
  if (!token) return NextResponse.json({ error: "Unknown or unverified token" }, { status: 400 });
  if (!/^\d+$/.test(usdcUnits) || usdcUnits === "0") return NextResponse.json({ error: "usdcUnits must be a positive integer" }, { status: 400 });
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps > 10_000) return NextResponse.json({ error: "slippageBps out of range" }, { status: 400 });

  const url = `${BASE}/quote?inputMint=${USDC_MINT}&outputMint=${token.mint}&amount=${usdcUnits}&slippageBps=${slippageBps}&restrictIntermediateTokens=true`;
  try {
    const res = await fetch(url, { headers: headers(), cache: "no-store" });
    const text = await res.text();
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return NextResponse.json({ error: `Jupiter returned non-JSON (${res.status})` }, { status: 502 });
    }
    if (!res.ok) {
      const msg = (body as { error?: string })?.error ?? `Jupiter error ${res.status}`;
      return NextResponse.json({ error: msg }, { status: res.status === 429 ? 429 : 422 });
    }
    return NextResponse.json({ quote: body, fetchedAt: new Date().toISOString() });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Jupiter request failed" }, { status: 502 });
  }
}

/** POST /api/jupiter { quoteResponse, userPublicKey } : builds the swap transaction the wallet signs. */
export async function POST(req: NextRequest) {
  let body: { quoteResponse?: { inputMint?: string; outputMint?: string }; userPublicKey?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const q = body.quoteResponse;
  if (!q || q.inputMint !== USDC_MINT || !q.outputMint || !PICKER_TOKENS.some((t) => t.mint === q.outputMint)) return NextResponse.json({ error: "Quote is not a USDC to verified-token swap" }, { status: 400 });
  if (!body.userPublicKey || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(body.userPublicKey)) return NextResponse.json({ error: "Invalid userPublicKey" }, { status: 400 });

  try {
    const res = await fetch(`${BASE}/swap`, {
      method: "POST",
      headers: { ...headers(), "content-type": "application/json" },
      body: JSON.stringify({
        quoteResponse: q,
        userPublicKey: body.userPublicKey,
        dynamicComputeUnitLimit: true,
        wrapAndUnwrapSol: false,
      }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.swapTransaction) {
      return NextResponse.json({ error: json?.error ?? `Jupiter swap build failed (${res.status})` }, { status: 422 });
    }
    return NextResponse.json({ swapTransaction: json.swapTransaction, lastValidBlockHeight: json.lastValidBlockHeight });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Jupiter request failed" }, { status: 502 });
  }
}
