import Link from "next/link";
import AddressForm from "./AddressForm";
import Attribution from "./Attribution";
import { ConnectCTA } from "@/components/Wallet";
import { DotAmount, DotGrid, GlassCard } from "@/components/ui";

const EXAMPLE = "AapsgZQRhmvaA9YnsHMQA6EKQZ7xWh1MUANKSzTqUQcM";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col gap-5 px-4 pt-6 pb-12">
      <div className="flex items-center justify-between px-1">
        <span className="font-dot text-lg tracking-widest">HAIRCUT</span>
        <span className="font-mono text-[10px] text-white/35">SOLANA · MAINNET</span>
      </div>

      <section className="rise flex flex-col gap-3 px-1 pt-6">
        <h1 className="text-[34px] leading-[1.05] font-semibold tracking-tight">
          Your wallet says one number.
          <span className="block text-white/45">The market pays another.</span>
        </h1>
        <p className="text-[15px] text-white/60">
          Wallets show price × balance. That counts tokens nobody trades, pools too thin to sell
          into, fake copies of real stocks, and junk. Haircut shows what you could actually sell
          for, then clears the junk and gives you the SOL back.
        </p>
      </section>

      {/* Preview card, in the product's own visual language */}
      <GlassCard className="rise flex flex-col gap-4 p-5" style={{ animationDelay: "80ms" }}>
        <div className="flex items-center justify-between text-[13px] text-white/60">
          <span>Wallet says</span>
          <DotAmount value={4210} className="text-lg text-white/45 line-through decoration-rose-300/70" />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] text-white/60">You could actually sell for</span>
          <DotAmount value={2860.4} className="text-[44px] text-white" />
        </div>
        <div className="flex items-end justify-between">
          <span className="font-mono text-[11px] text-rose-200">−32% haircut · example</span>
          <DotGrid filled={0.68} cols={9} rows={3} />
        </div>
      </GlassCard>

      <div className="rise flex flex-col gap-3" style={{ animationDelay: "140ms" }}>
        <ConnectCTA />
        <div className="flex items-center gap-3 px-2 text-[11px] text-white/35">
          <span className="h-px flex-1 bg-white/10" /> or check any address read-only <span className="h-px flex-1 bg-white/10" />
        </div>
        <AddressForm />
        <Link href={`/w/${EXAMPLE}`} className="self-start rounded-full px-3 py-1 text-[12px] text-white/55 underline-offset-4 hover:text-white hover:underline">
          Try an example wallet →
        </Link>
      </div>

      <ul className="rise grid grid-cols-3 gap-2 text-center text-[11px] text-white/60" style={{ animationDelay: "200ms" }}>
        {[
          ["Real exit value", "after slippage"],
          ["Fake & dead", "tokens flagged"],
          ["SOL back", "from junk"],
        ].map(([a, b]) => (
          <li key={a} className="glass rounded-[20px] px-2 py-3">
            <span className="block font-medium text-white">{a}</span>
            {b}
          </li>
        ))}
      </ul>

      <Attribution />
    </main>
  );
}
