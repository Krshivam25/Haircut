"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import type { HoldingReport, WalletReport } from "@/lib/report";
import type { CleanupCandidate } from "@/lib/cleanupPlan";
import type { Status } from "@/lib/labels";
import { short } from "@/lib/labels";
import { Chip, DotAmount, DotGrid, GlassCard, Sheet, TokenIcon, cx, sol, usd, usdShort, CHIP } from "./ui";
import { WalletPill } from "./Wallet";
import CleanupSheet from "./CleanupSheet";

const ORDER: Status[] = ["fake", "risky", "dead", "hard_to_sell", "spam", "ok"];

export default function ReportView({
  report,
  candidates,
  openCleanup = false,
}: {
  report: WalletReport;
  candidates: CleanupCandidate[] | null;
  openCleanup?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [detail, setDetail] = useState<HoldingReport | null>(null);
  const [cleanOpen, setCleanOpen] = useState(openCleanup && !!candidates?.length);
  const [copied, setCopied] = useState(false);

  const lost = report.marketValueUsd - report.exitValueUsd;
  const pct = Math.round(report.haircut * 1000) / 10;
  const sellable = report.marketValueUsd > 0 ? report.exitValueUsd / report.marketValueUsd : 1;
  const holdings = [...report.holdings].sort(
    (a, b) => ORDER.indexOf(a.label.status) - ORDER.indexOf(b.label.status) || b.marketValueUsd - a.marketValueUsd,
  );
  const reclaim = (candidates ?? []).reduce((s, c) => s + c.lamports, 0);
  const junkCount = candidates?.length ?? report.counts.spam;
  const problems = report.counts.fake + report.counts.risky + report.counts.dead + report.counts.hard_to_sell;

  const refresh = () => start(() => router.refresh());

  // When the user switches account inside their wallet while looking at their own
  // report, follow them to the new account's report.
  const { publicKey } = useWallet();
  const prevKey = useRef<string | null>(null);
  useEffect(() => {
    const now = publicKey?.toBase58() ?? null;
    const prev = prevKey.current;
    prevKey.current = now;
    if (prev && now && prev !== now && prev === report.address) router.replace(`/w/${now}`);
  }, [publicKey, report.address, router]);

  // `?cleanup=1` (from "Clean up my wallet") opened the sheet via initial state; tidy the URL.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("cleanup")) {
      url.searchParams.delete("cleanup");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <div className="rise relative z-30">
        <WalletPill address={report.address} onCleanup={candidates?.length ? () => setCleanOpen(true) : undefined} />
      </div>

      {/* Balance */}
      <GlassCard className="rise flex flex-col gap-4 p-5" style={{ animationDelay: "60ms" }}>
        <div className="flex items-center justify-between text-[13px] text-white/60">
          <span>Wallet says</span>
          <DotAmount value={report.marketValueUsd} className="text-lg text-white/45 line-through decoration-rose-300/70" />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] text-white/60">You could actually sell for</span>
          <DotAmount value={report.exitValueUsd} className="text-[44px] text-white sm:text-[52px]" />
        </div>
        <div className="flex items-center justify-between font-mono text-[11px] text-white/50">
          <span className={cx(pct >= 0.5 ? "text-rose-200" : "text-emerald-200")}>
            {pct >= 0.5 ? `−${pct}% haircut · ${usdShort(lost)} stuck` : "No real haircut"}
          </span>
          <span>{report.holdings.length} tokens</span>
        </div>
      </GlassCard>

      {/* Actions */}
      <div className="rise grid grid-cols-3 gap-2" style={{ animationDelay: "120ms" }}>
        <button
          onClick={() => setCleanOpen(true)}
          disabled={!candidates?.length}
          className="glass flex h-14 items-center justify-between rounded-[20px] px-4 text-sm transition hover:bg-white/10 disabled:opacity-40"
        >
          Clean up <span className="text-lg">+</span>
        </button>
        <button
          onClick={async () => {
            await navigator.clipboard?.writeText(window.location.href).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="glass flex h-14 items-center justify-between rounded-[20px] px-4 text-sm transition hover:bg-white/10"
        >
          {copied ? "Copied" : "Share"} <span className="text-lg">→</span>
        </button>
        <button
          onClick={refresh}
          className="glass flex h-14 items-center justify-between rounded-[20px] px-4 text-sm transition hover:bg-white/10"
        >
          {pending ? "…" : "Re-check"} <span className={cx("text-lg", pending && "animate-spin")}>↻</span>
        </button>
      </div>

      {/* Tiles */}
      <div className="rise grid grid-cols-2 gap-2" style={{ animationDelay: "180ms" }}>
        <GlassCard className="flex flex-col items-center gap-3 rounded-[30px] p-4 text-center">
          <div>
            <DotAmount text={`${Math.round(sellable * 100)}%`} dimCents={false} className="text-2xl" />
            <div className="text-[12px] text-white/60">Sellable</div>
          </div>
          <DotGrid filled={sellable} />
          <div className="font-mono text-[10px] text-white/45">
            {problems} problem token{problems === 1 ? "" : "s"}
          </div>
        </GlassCard>
        <button onClick={() => candidates?.length && setCleanOpen(true)} className="text-left">
          <GlassCard hi={junkCount > 0} className="flex h-full flex-col items-center gap-3 rounded-[30px] p-4 text-center">
            <div>
              <DotAmount text={candidates ? `+${sol(reclaim, 3)}` : `${junkCount}`} dimCents={false} className="text-2xl" />
              <div className="text-[12px] text-white/70">{candidates ? "SOL to reclaim" : "Junk tokens"}</div>
            </div>
            <DotGrid mode="bars" bars={[0.25, 0.5, 0.25, 0.75, 0.5, 1, 0.75]} />
            <div className="font-mono text-[10px] text-white/60">
              {junkCount} junk / empty account{junkCount === 1 ? "" : "s"}
            </div>
          </GlassCard>
        </button>
      </div>

      {/* Status summary */}
      <div className="rise flex flex-wrap gap-1.5 px-1 pt-1" style={{ animationDelay: "220ms" }}>
        {ORDER.filter((s) => report.counts[s] > 0).map((s) => (
          <span key={s} className={cx("rounded-full px-2.5 py-1 text-[11px]", CHIP[s].cls)}>
            {report.counts[s]} {CHIP[s].text}
          </span>
        ))}
      </div>

      {/* Holdings */}
      <GlassCard className="rise flex flex-col p-1.5" style={{ animationDelay: "260ms" }}>
        {holdings.map((h) => (
          <button
            key={h.mint}
            onClick={() => setDetail(h)}
            className="flex items-center gap-3 rounded-[20px] px-3 py-3 text-left transition hover:bg-white/[0.06]"
          >
            <TokenIcon src={h.imageUrl} symbol={h.symbol || h.mint} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate font-medium">{h.symbol || short(h.mint)}</span>
                <Chip status={h.label.status} />
              </span>
              <span className="block truncate text-[12px] text-white/50">{h.label.reason}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-mono text-[11px] text-white/40">{usdShort(h.marketValueUsd)}</span>
              <span className="block font-mono text-sm">{usdShort(h.exitValueUsd)}</span>
            </span>
          </button>
        ))}
      </GlassCard>

      <p className="px-1 font-mono text-[10px] text-white/30">
        Checked {new Date(report.generatedAt).toUTCString()}
      </p>

      <Sheet open={!!detail} onClose={() => setDetail(null)} title="Token details">
        {detail && <Detail h={detail} />}
      </Sheet>
      {candidates && (
        <CleanupSheet
          key={candidates.map((c) => c.pubkey).join()}
          open={cleanOpen}
          onClose={() => setCleanOpen(false)}
          address={report.address}
          candidates={candidates}
          onDone={refresh}
        />
      )}
    </div>
  );
}

function Detail({ h }: { h: HoldingReport }) {
  const rows: [string, string][] = [
    ["Listed value", usd(h.marketValueUsd)],
    ["Could sell for", usd(h.exitValueUsd)],
    ["Price", h.priceUsd ? `$${h.priceUsd.toPrecision(4)}` : "n/a"],
    ["Money in its pools", usdShort(h.totalReserveUsd)],
    ["Last trade", h.lastTradeTs ? new Date(h.lastTradeTs * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "n/a"],
    ["Balance", h.balance.toLocaleString("en-US", { maximumFractionDigits: 4 })],
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <TokenIcon src={h.imageUrl} symbol={h.symbol} size={44} />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-lg font-semibold">{h.symbol || short(h.mint)}</span>
            <Chip status={h.label.status} />
          </div>
          <div className="truncate text-sm text-white/50">{h.name}</div>
        </div>
      </div>
      <p className="text-[15px]">{h.label.reason}</p>
      {h.label.warnings.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {h.label.warnings.map((w) => (
            <li key={w} className="rounded-2xl bg-white/[0.05] px-3 py-2 text-sm text-white/75">
              {w}
            </li>
          ))}
        </ul>
      )}
      <dl className="glass grid grid-cols-2 gap-x-3 gap-y-2 rounded-2xl p-4 text-[13px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-white/50">{k}</dt>
            <dd className="text-right font-mono">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-1 text-[11px] text-white/40">
        <span>Where these numbers come from (CoinGecko API):</span>
        {h.sources.map((s) => (
          <span key={s.endpoint} className="font-mono">
            {s.endpoint} → {s.fields.join(", ")}
          </span>
        ))}
        <a className="mt-1 underline" href={`https://www.geckoterminal.com/solana/tokens/${h.mint}`} target="_blank" rel="noreferrer">
          Open on GeckoTerminal ↗
        </a>
      </div>
    </div>
  );
}
