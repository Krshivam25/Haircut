"use client";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { VersionedTransaction } from "@solana/web3.js";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CleanupCandidate } from "@/lib/cleanupPlan";
import { batches, feeLamports } from "@/lib/cleanupTx";
import { DotAmount, DotProgress, Sheet, SwipeToConfirm, TokenIcon, cx, sol, usdShort } from "./ui";
import { ConnectSheet } from "./Wallet";
import { short } from "@/lib/labels";

type Phase =
  | { k: "select" }
  | { k: "working"; step: 0 | 1 | 2; note: string }
  | { k: "done"; sigs: string[]; lamports: number }
  | { k: "error"; msg: string };

const STEPS = ["Preparing", "Approve in wallet", "Confirming"];

function b64ToBytes(b64: string) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function friendly(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  if (/reject|denied|cancel/i.test(m)) return "You cancelled in your wallet. Nothing was sent.";
  if (/blockhash|expired/i.test(m)) return "That took too long and the transaction expired. Nothing was sent. Try again.";
  if (/insufficient|0x1\b/i.test(m)) return "Your wallet needs a little SOL to pay the network fee (about 0.00001 SOL).";
  return m.length > 160 ? m.slice(0, 160) + "…" : m;
}

export default function CleanupSheet({
  open,
  onClose,
  address,
  candidates,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  address: string;
  candidates: CleanupCandidate[];
  onDone: () => void;
}) {
  const { publicKey, signAllTransactions, sendTransaction } = useWallet();
  const { connection } = useConnection();
  const [picked, setPicked] = useState<Set<string>>(
    () => new Set(candidates.filter((c) => c.preselect).map((c) => c.pubkey)),
  );
  const [phase, setPhase] = useState<Phase>({ k: "select" });
  const [connectOpen, setConnectOpen] = useState(false);
  const router = useRouter();
  const mine = publicKey?.toBase58() === address;

  const chosen = candidates.filter((c) => picked.has(c.pubkey));
  const rent = chosen.reduce((s, c) => s + c.lamports, 0);
  const fees = batches(chosen).reduce((s, b) => s + feeLamports(b.length), 0);
  const burnCount = chosen.filter((c) => c.kind !== "empty").length;
  const net = rent - fees;

  const toggle = (pk: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(pk)) n.delete(pk);
      else n.add(pk);
      return n;
    });

  async function run() {
    if (!publicKey) return;
    try {
      setPhase({ k: "working", step: 0, note: "Building and test-running your cleanup on Solana mainnet…" });
      const res = await fetch("/api/cleanup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ owner: address, accounts: [...picked] }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't prepare the cleanup.");
      if (!data.transactions?.length) throw new Error("None of the selected tokens can be cleaned up right now.");
      const txs = (data.transactions as string[]).map((t) => VersionedTransaction.deserialize(b64ToBytes(t)));

      setPhase({ k: "working", step: 1, note: `Approve ${txs.length > 1 ? `${txs.length} transactions` : "the transaction"} in your wallet.` });
      const sigs: string[] = [];
      if (signAllTransactions) {
        const signed = await signAllTransactions(txs);
        setPhase({ k: "working", step: 2, note: "Sending to Solana and waiting for confirmation…" });
        for (const tx of signed) {
          const sig = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: false, maxRetries: 3 });
          sigs.push(sig);
        }
      } else {
        for (const tx of txs) sigs.push(await sendTransaction(tx, connection));
        setPhase({ k: "working", step: 2, note: "Waiting for confirmation…" });
      }
      await Promise.all(
        sigs.map((signature) =>
          connection.confirmTransaction(
            { signature, blockhash: data.blockhash, lastValidBlockHeight: data.lastValidBlockHeight },
            "confirmed",
          ),
        ),
      );
      setPhase({ k: "done", sigs, lamports: data.summary.netLamports });
      onDone();
    } catch (e) {
      setPhase({ k: "error", msg: friendly(e) });
    }
  }

  const title = phase.k === "done" ? "Cleaned up" : "Clean up";
  const busy = phase.k === "working";

  return (
    <Sheet open={open} onClose={busy ? () => {} : onClose} title={title}>
      {phase.k === "done" ? (
        <div className="flex flex-col items-center gap-5 py-4 text-center">
          <span className="text-sm text-white/60">Back in your wallet</span>
          <DotAmount text={`+${sol(phase.lamports, 5)}`} dimCents={false} className="text-5xl text-white" />
          <span className="text-sm text-white/60">SOL</span>
          <DotProgress steps={STEPS} active={3} done />
          <div className="flex w-full flex-col gap-2">
            {phase.sigs.map((s) => (
              <a key={s} href={`https://solscan.io/tx/${s}`} target="_blank" rel="noreferrer" className="glass rounded-2xl px-4 py-3 text-sm">
                View on Solscan · <span className="font-mono text-white/60">{short(s)}</span> ↗
              </a>
            ))}
          </div>
          <button onClick={onClose} className="glass-hi w-full rounded-full py-3.5 font-semibold">
            Done
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col items-center gap-2 pt-1 text-center">
            <span className="text-sm text-white/60">You&apos;re getting back</span>
            <DotAmount text={`+${sol(Math.max(0, net))}`} dimCents={false} className="text-[44px] text-white" />
            <span className="text-xs text-white/50">
              SOL · from {chosen.length} account{chosen.length === 1 ? "" : "s"}
            </span>
          </div>

          {phase.k === "working" ? (
            <div className="glass flex flex-col gap-3 rounded-3xl p-4">
              <DotProgress steps={STEPS} active={phase.step} dotsPerStep={10} />
              <p className="text-sm text-white/70">{phase.note}</p>
            </div>
          ) : (
            <>
              <ul className="flex max-h-[38vh] flex-col gap-1.5 overflow-y-auto pr-1">
                {candidates.map((c) => {
                  const on = picked.has(c.pubkey);
                  return (
                    <li key={c.pubkey}>
                      <button
                        onClick={() => toggle(c.pubkey)}
                        className={cx("flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition", on ? "bg-white/10" : "bg-white/[0.03] opacity-70")}
                      >
                        <TokenIcon src={c.imageUrl} symbol={c.symbol || c.mint} size={30} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {c.symbol || short(c.mint)}{" "}
                            <span className="text-[11px] font-normal text-white/40">
                              {c.kind === "empty" ? "empty" : c.kind === "leftover" ? `tiny leftover · ${usdShort(c.valueUsd)}` : `junk · ${usdShort(c.valueUsd)}`}
                            </span>
                          </span>
                          <span className="block font-mono text-[11px] text-white/40">+{sol(c.lamports)} SOL</span>
                        </span>
                        <span className={cx("flex h-5 w-5 items-center justify-center rounded-full border text-[11px]", on ? "border-violet-300 bg-violet-400 text-black" : "border-white/25")}>
                          {on ? "✓" : ""}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              <dl className="flex flex-col gap-1.5 text-[13px]">
                <div className="flex justify-between"><dt className="text-white/55">Deposits returned</dt><dd className="font-mono">{sol(rent)} SOL</dd></div>
                <div className="flex justify-between"><dt className="text-white/55">Tokens destroyed</dt><dd className="font-mono">{burnCount}</dd></div>
                <div className="flex justify-between"><dt className="text-white/55">Network fee</dt><dd className="font-mono">−{sol(fees, 6)} SOL</dd></div>
                <div className="flex justify-between border-t border-white/10 pt-1.5 font-medium"><dt>You get</dt><dd className="font-mono">{sol(Math.max(0, net))} SOL</dd></div>
              </dl>

              {burnCount > 0 && (
                <p className="rounded-2xl bg-amber-300/10 px-3 py-2 text-xs text-amber-100/90">
                  Selected tokens with a balance are destroyed for good. Untick anything you want to keep.
                </p>
              )}
              {phase.k === "error" && (
                <p className="rounded-2xl bg-rose-400/10 px-3 py-2 text-xs text-rose-100">{phase.msg}</p>
              )}

              {mine ? (
                <SwipeToConfirm label={chosen.length ? "Swipe to clean up" : "Pick something to clean"} disabled={!chosen.length || net <= 0} onConfirm={run} />
              ) : publicKey ? (
                <div className="flex flex-col gap-2">
                  <button
                    onClick={() => {
                      onClose();
                      router.push(`/w/${publicKey.toBase58()}?cleanup=1`);
                    }}
                    className="glass-hi h-[60px] rounded-full font-semibold"
                  >
                    Clean up my wallet ({short(publicKey.toBase58())}) →
                  </button>
                  <p className="text-center text-[11px] text-white/45">
                    Only the owner can clean up {short(address)}. To do it, switch to that account
                    inside your wallet app, and Haircut will follow automatically.
                  </p>
                </div>
              ) : (
                <button onClick={() => setConnectOpen(true)} className="glass-hi h-[60px] rounded-full font-semibold">
                  Connect this wallet to clean up
                </button>
              )}
              <p className="text-center text-[11px] text-white/35">
                Runs on Solana mainnet. Test-run before you sign. Your wallet shows the exact transaction.
              </p>
            </>
          )}
        </div>
      )}
      <ConnectSheet open={connectOpen} onClose={() => setConnectOpen(false)} />
    </Sheet>
  );
}
