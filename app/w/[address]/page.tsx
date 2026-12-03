import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { buildReport } from "@/lib/report";
import { cleanupCandidates, type CleanupCandidate } from "@/lib/cleanupPlan";
import AddressForm from "../../AddressForm";
import Attribution from "../../Attribution";
import ReportView from "@/components/ReportView";
import { WalletPill } from "@/components/Wallet";
import { DotProgress, GlassCard } from "@/components/ui";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col gap-4 px-4 pt-6 pb-12">
      <div className="flex items-center justify-between px-1">
        <Link href="/" className="font-dot text-lg tracking-widest text-white">
          HAIRCUT
        </Link>
        <span className="font-mono text-[10px] text-white/35">SOLANA · MAINNET</span>
      </div>
      {children}
      <Attribution />
    </main>
  );
}

function Problem({ title, body, address, pill }: { title: string; body: string; address?: string; pill?: boolean }) {
  return (
    <Shell>
      {pill && address && (
        <div className="relative z-30">
          <WalletPill address={address} />
        </div>
      )}
      <GlassCard className="flex flex-col gap-3 p-6">
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="text-sm text-white/60">{body}</p>
      </GlassCard>
      <AddressForm initial={address} />
    </Shell>
  );
}

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function ReportPage({ params, searchParams }: { params: Promise<{ address: string }>; searchParams: SP }) {
  return (
    <Suspense fallback={<Scanning />}>
      <Report params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function Scanning() {
  return (
    <Shell>
      <GlassCard className="flex flex-col gap-5 p-5">
        <span className="text-[13px] text-white/60">Checking your wallet</span>
        <span className="font-dot text-[44px] leading-none text-white/25">$-,---.--</span>
        <DotProgress steps={["Reading wallet", "Checking pools", "Safety checks"]} active={1} dotsPerStep={9} />
        <p className="text-sm text-white/50">
          Looking up what every token could really sell for, whether anyone still trades it, and whether it&apos;s real.
        </p>
      </GlassCard>
    </Shell>
  );
}

async function Report({ params, searchParams }: { params: Promise<{ address: string }>; searchParams: SP }) {
  await connection(); // always render per request: live wallet data
  const { address: raw } = await params;
  const address = decodeURIComponent(raw).trim();
  try {
    new PublicKey(address);
  } catch {
    return (
      <Problem
        title="That doesn't look like a Solana wallet"
        body="A Solana address is 32–44 letters and numbers, like the one in your Phantom or Solflare wallet."
        address={address}
      />
    );
  }

  let report;
  try {
    report = await buildReport(address);
  } catch {
    return (
      <Problem
        title="We couldn't check this wallet right now"
        body="Our data source didn't answer in time. Wait a minute and try again."
        address={address}
      />
    );
  }

  if (report.holdings.length === 0) {
    return (
      <Problem
        title="This wallet is empty"
        body="No tokens and nothing to clean up here. Check another address below, or use the menu above to switch wallets."
        address={address}
        pill
      />
    );
  }

  let candidates: CleanupCandidate[] | null = null;
  try {
    candidates = await cleanupCandidates(address, report);
  } catch (e) {
    console.error("token accounts unavailable", e instanceof Error ? e.message : e);
  }

  return (
    <Shell>
      <ReportView report={report} candidates={candidates} openCleanup={(await searchParams).cleanup === "1"} />
    </Shell>
  );
}
