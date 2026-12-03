import type { NextRequest } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { buildCleanup, cleanupCandidates } from "@/lib/cleanupPlan";
import { summarize } from "@/lib/cleanupTx";

function validOwner(owner: unknown): owner is string {
  if (typeof owner !== "string") return false;
  try {
    new PublicKey(owner);
    return true;
  } catch {
    return false;
  }
}

/** GET /api/cleanup?owner=… → what can be cleaned up, and how much SOL comes back. */
export async function GET(req: NextRequest) {
  const owner = req.nextUrl.searchParams.get("owner");
  if (!validOwner(owner)) return Response.json({ error: "Invalid wallet address." }, { status: 400 });
  try {
    const candidates = await cleanupCandidates(owner);
    return Response.json({ candidates, summary: summarize(candidates) });
  } catch (e) {
    console.error("cleanup GET failed", e instanceof Error ? e.message : e);
    return Response.json({ error: "Couldn't read this wallet's token accounts. Try again." }, { status: 502 });
  }
}

/** POST { owner, accounts: string[] } → simulated, unsigned v0 transactions (base64). */
export async function POST(req: NextRequest) {
  let body: { owner?: unknown; accounts?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  const { owner, accounts } = body;
  if (!validOwner(owner)) return Response.json({ error: "Invalid wallet address." }, { status: 400 });
  if (!Array.isArray(accounts) || accounts.length === 0 || accounts.length > 200 || !accounts.every((a) => typeof a === "string"))
    return Response.json({ error: "Pick at least one token to clean up." }, { status: 400 });
  try {
    const result = await buildCleanup(owner, accounts as string[]);
    return Response.json(result);
  } catch (e) {
    console.error("cleanup POST failed", e instanceof Error ? e.message : e);
    return Response.json({ error: "Couldn't prepare the cleanup. Try again." }, { status: 502 });
  }
}
