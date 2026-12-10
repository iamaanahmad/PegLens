"use client";

import { useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { VersionedTransaction } from "@solana/web3.js";
import { buildSwapTransaction } from "@/lib/jupiter";
import { evaluateSize, fetchReference, referenceIsStale } from "@/lib/engine";
import { slippageFromLimit } from "@/lib/sizing";
import { signedPct, usd } from "@/lib/format";

type Props = {
  token: string;
  sizeUsdc: number;
  budget: number;
  limitBps: number;
  stale: boolean;
};

export default function ExecutePanel({ token, sizeUsdc, budget, limitBps, stale }: Props) {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);

  const slippage = slippageFromLimit(limitBps);
  const disabledReason = !publicKey
    ? "Connect a wallet to execute."
    : stale
      ? "Reference price is stale. Refresh before executing."
      : sizeUsdc <= 0
        ? "No size qualifies, so there is nothing to execute."
        : null;

  async function execute() {
    setBusy(true);
    setError(null);
    setSignature(null);
    try {
      if (!publicKey) throw new Error("Wallet not connected");
      setStatus("Re-checking reference and quote...");
      const ref = await fetchReference(token, true);
      if (referenceIsStale(ref)) throw new Error("Reference price is stale. Try again after CoinGecko updates.");
      const { rung, raw } = await evaluateSize(token, sizeUsdc, ref.price, limitBps);
      if (rung.status === "no-quote" || !raw) throw new Error(`No quote: ${rung.status === "no-quote" ? rung.reason : "missing"}`);
      if (!rung.qualifies) throw new Error(`The price moved. ${usd(sizeUsdc, 0)} now has a premium of ${signedPct(rung.premium)}, over your limit. Refresh the sizing.`);

      setStatus("Building transaction...");
      const b64 = await buildSwapTransaction(raw, publicKey.toBase58());
      const tx = VersionedTransaction.deserialize(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

      setStatus("Waiting for wallet approval...");
      const sig = await sendTransaction(tx, connection, { maxRetries: 3 });

      setStatus("Confirming...");
      const latest = await connection.getLatestBlockhash("confirmed");
      const conf = await connection.confirmTransaction({ signature: sig, ...latest }, "confirmed");
      if (conf.value.err) throw new Error(`Transaction failed onchain: ${JSON.stringify(conf.value.err)}`);
      setSignature(sig);
      setStatus(null);
    } catch (e) {
      setStatus(null);
      setError(e instanceof Error ? e.message : "Swap failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <h2 className="mb-2 text-lg font-semibold">Execute</h2>
      <p className="text-sm text-slate-300">
        {sizeUsdc < budget
          ? `Executes the qualifying size of ${usd(sizeUsdc, 0)}, not the full ${usd(budget, 0)} budget.`
          : `Executes the full ${usd(sizeUsdc, 0)} budget.`}{" "}
        Slippage tolerance: {slippage} bps ({(slippage / 100).toFixed(2)}%), set from your premium limit.
      </p>
      <button className="btn-primary mt-3" disabled={busy || !!disabledReason} onClick={execute}>
        {busy ? "Working..." : `Swap ${usd(sizeUsdc, 0)} USDC`}
      </button>
      {disabledReason && <p className="mt-2 text-sm text-slate-400">{disabledReason}</p>}
      {status && <p className="mt-2 text-sm text-slate-300">{status}</p>}
      {error && <p className="mt-2 text-sm text-rose-400">{error}</p>}
      {signature && (
        <p className="mt-2 break-all text-sm text-emerald-300">
          Confirmed.{" "}
          <a className="underline" href={`https://solscan.io/tx/${signature}`} target="_blank" rel="noreferrer">
            {signature}
          </a>
        </p>
      )}
    </div>
  );
}
