import type { NextRequest } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { buildReport } from "@/lib/report";
import { CoinGeckoError } from "@/lib/coingecko";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ address: string }> }) {
  const { address } = await ctx.params;
  try {
    new PublicKey(address);
  } catch {
    return Response.json({ error: "That doesn't look like a Solana wallet address." }, { status: 400 });
  }
  try {
    const report = await buildReport(address);
    return Response.json(report, {
      headers: { "cache-control": "public, s-maxage=60, stale-while-revalidate=300" },
    });
  } catch (e) {
    const status = e instanceof CoinGeckoError ? (e.status === 429 ? 429 : 502) : 500;
    console.error("report failed", address, e instanceof Error ? e.message : e);
    return Response.json({ error: "Couldn't build the report right now. Try again in a minute." }, { status });
  }
}
