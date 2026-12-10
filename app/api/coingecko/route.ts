import { NextRequest, NextResponse } from "next/server";
import { getRisk, getRwaReference, UpstreamError } from "@/lib/rwa";

export const dynamic = "force-dynamic";

/** GET /api/coingecko?token=SPYx&kind=reference|risk[&force=1]. The CoinGecko key never leaves the server. */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const token = p.get("token") ?? "";
  const kind = p.get("kind") ?? "reference";
  try {
    if (kind === "reference") {
      return NextResponse.json(await getRwaReference(token, p.get("force") === "1"));
    }
    if (kind === "risk") {
      return NextResponse.json(await getRisk(token));
    }
    return NextResponse.json({ error: "kind must be reference or risk" }, { status: 400 });
  } catch (e) {
    const status = e instanceof UpstreamError ? e.status : 500;
    const error = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error }, { status });
  }
}
