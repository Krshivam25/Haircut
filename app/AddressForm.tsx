"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function AddressForm({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="glass flex items-center gap-2 rounded-full p-1.5 pl-5"
      onSubmit={(e) => {
        e.preventDefault();
        const a = value.trim();
        if (!a) return;
        setBusy(true);
        router.push(`/w/${encodeURIComponent(a)}`);
      }}
    >
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Paste a Solana address"
        spellCheck={false}
        aria-label="Solana wallet address"
        className="min-w-0 flex-1 bg-transparent font-mono text-[13px] outline-none placeholder:text-white/30"
      />
      <button
        disabled={busy || !value.trim()}
        className="h-11 shrink-0 rounded-full bg-white/15 px-5 text-sm font-medium transition hover:bg-white/25 disabled:opacity-40"
      >
        {busy ? "Checking…" : "Check"}
      </button>
    </form>
  );
}
