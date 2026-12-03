"use client";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletReadyState, type WalletName } from "@solana/wallet-adapter-base";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Sheet, cx } from "./ui";
import { short } from "@/lib/labels";

/** Glass wallet picker listing installed Wallet Standard wallets (Phantom, Solflare, Backpack…). */
export function ConnectSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { wallets, wallet, select, connect, disconnect, connecting, connected, publicKey } = useWallet();
  const installed = wallets.filter(
    (w) => w.readyState === WalletReadyState.Installed || w.readyState === WalletReadyState.Loadable,
  );

  // wallet-adapter's select() ignores the wallet that's already selected, so handle each case.
  async function pick(name: WalletName) {
    if (wallet?.adapter.name === name) {
      if (!connected) await connect().catch(() => {}); // e.g. the first prompt was cancelled
      onClose();
      return;
    }
    if (connected) await disconnect().catch(() => {});
    select(name); // autoConnect connects the newly selected wallet
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} title={connected ? "Your wallet" : "Connect a wallet"}>
      {connected && publicKey && wallet && (
        <div className="glass-hi mb-3 flex items-center gap-3 rounded-2xl px-4 py-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={wallet.adapter.icon} alt="" width={32} height={32} className="rounded-lg" />
          <span className="flex-1">
            <span className="block text-sm font-medium">Connected · {wallet.adapter.name}</span>
            <span className="block font-mono text-[11px] text-white/60">{short(publicKey.toBase58())}</span>
          </span>
          <button
            onClick={() => disconnect().catch(() => {})}
            className="rounded-full bg-white/20 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/30"
          >
            Disconnect
          </button>
        </div>
      )}
      {connected && (
        <p className="mb-3 text-xs text-white/60">
          To use a different account, switch it inside {wallet?.adapter.name ?? "your wallet"}. Haircut
          follows automatically. Or pick another wallet below.
        </p>
      )}
      {installed.length === 0 ? (
        <div className="flex flex-col gap-3 text-sm text-white/70">
          <p>We didn&apos;t find a Solana wallet in this browser.</p>
          <a className="glass rounded-2xl px-4 py-3 text-white" href="https://phantom.com/download" target="_blank" rel="noreferrer">
            Get Phantom →
          </a>
          <a className="glass rounded-2xl px-4 py-3 text-white" href="https://solflare.com/download" target="_blank" rel="noreferrer">
            Get Solflare →
          </a>
          <p className="text-white/40">Or close this and paste any wallet address to check it read-only.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {installed.map((w) => (
            <li key={w.adapter.name}>
              <button
                disabled={connecting}
                onClick={() => pick(w.adapter.name as WalletName)}
                className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-3 text-left transition hover:border-violet-300/40 hover:bg-violet-400/15 disabled:opacity-50"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={w.adapter.icon} alt="" width={28} height={28} className="rounded-md" />
                </span>
                <span className="flex-1 font-medium text-white/90">{w.adapter.name}</span>
                {connected && wallet?.adapter.name === w.adapter.name ? (
                  <span className="rounded-full bg-emerald-300/15 px-2 py-0.5 text-[10px] text-emerald-200">In use</span>
                ) : (
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/60">Detected</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-white/45">
        Haircut only reads your public address. Nothing moves unless you approve a transaction in your wallet.
      </p>
    </Sheet>
  );
}

/** Primary CTA on the landing page: connect, then jump to the report for that wallet. */
export function ConnectCTA() {
  const { publicKey, connecting } = useWallet();
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const wanted = useRef(false);
  useEffect(() => {
    if (publicKey && wanted.current) router.push(`/w/${publicKey.toBase58()}`);
  }, [publicKey, router]);
  return (
    <>
      <button
        onClick={() => {
          if (publicKey) return router.push(`/w/${publicKey.toBase58()}`);
          wanted.current = true;
          setOpen(true);
        }}
        className="glass-hi flex h-14 w-full items-center justify-between rounded-full pr-2 pl-6 text-[15px] font-semibold text-white transition hover:brightness-110"
      >
        {publicKey ? `Check ${short(publicKey.toBase58())}` : connecting ? "Connecting…" : "Connect wallet"}
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20">→</span>
      </button>
      <ConnectSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Top pill: which wallet we're looking at, and whether it's the connected one. */
export function WalletPill({ address, onCleanup }: { address: string; onCleanup?: () => void }) {
  const { publicKey, disconnect } = useWallet();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const mine = publicKey?.toBase58() === address;
  const me = publicKey?.toBase58();

  // Close on outside click / Escape.
  useEffect(() => {
    if (!menu) return;
    const down = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setMenu(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, [menu]);

  const item = "flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-white/[0.07]";
  const act = (fn: () => void) => () => {
    setMenu(false);
    fn();
  };

  return (
    <div className="relative" ref={root}>
      <button
        onClick={() => setMenu((m) => !m)}
        aria-haspopup="menu"
        aria-expanded={menu}
        className="glass flex w-full items-center gap-3 rounded-[22px] px-3 py-2.5 text-left"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-300 to-violet-600 font-dot text-sm">
          ◎
        </span>
        <span className="flex-1">
          <span className="block text-sm font-medium">{mine ? "Your wallet" : "Viewing wallet"}</span>
          <span className="block font-mono text-[11px] text-white/45">{short(address)}</span>
        </span>
        <span className={cx("rounded-full px-2 py-0.5 text-[10px]", mine ? "bg-emerald-300/15 text-emerald-200" : "bg-white/10 text-white/50")}>
          {mine ? "Connected" : "Read-only"}
        </span>
        <span className={cx("text-white/40 transition", menu && "rotate-180")}>⌄</span>
      </button>
      {menu && (
        <div
          role="menu"
          className="fade-enter absolute top-full right-0 left-0 z-40 mt-2 flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#150f2a] text-sm shadow-[0_20px_60px_-10px_rgba(0,0,0,0.85)]"
        >
          {mine && onCleanup && (
            <button role="menuitem" className={item} onClick={act(onCleanup)}>
              Clean up junk <span className="text-white/40">+</span>
            </button>
          )}
          {mine && (
            <button
              role="menuitem"
              className={item}
              onClick={async () => {
                await navigator.clipboard?.writeText(address).catch(() => {});
                setCopied(true);
                setTimeout(() => { setCopied(false); setMenu(false); }, 900);
              }}
            >
              {copied ? "Copied" : "Copy address"} <span className="text-white/40">⧉</span>
            </button>
          )}
          {me && !mine && (
            <>
              <button role="menuitem" className={item} onClick={act(() => router.push(`/w/${me}`))}>
                Check my wallet ({short(me)}) <span className="text-white/40">→</span>
              </button>
              <button role="menuitem" className={item} onClick={act(() => router.push(`/w/${me}?cleanup=1`))}>
                Clean up my wallet <span className="text-white/40">+</span>
              </button>
            </>
          )}
          {!me && (
            <button role="menuitem" className={item} onClick={act(() => setOpen(true))}>
              Connect a wallet <span className="text-white/40">→</span>
            </button>
          )}
          {me && (
            <button role="menuitem" className={item} onClick={act(() => setOpen(true))}>
              Switch wallet <span className="text-white/40">⇄</span>
            </button>
          )}
          <button role="menuitem" className={item} onClick={act(() => router.push("/"))}>
            Check another address <span className="text-white/40">↗</span>
          </button>
          {me && (
            <button role="menuitem" className={cx(item, "text-rose-200")} onClick={act(() => { disconnect().catch(() => {}); })}>
              Disconnect <span className="text-rose-200/50">⏻</span>
            </button>
          )}
        </div>
      )}
      <ConnectSheet open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
