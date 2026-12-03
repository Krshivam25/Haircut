import "server-only";
import { Connection, PublicKey, type ParsedAccountData } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID, NATIVE_MINT } from "@solana/spl-token";

export interface TokenAccount {
  pubkey: string;
  mint: string;
  amountRaw: string;
  decimals: number;
  uiAmount: number;
  lamports: number;
  program: "token" | "token-2022";
  /** false when the account can't be closed by us (frozen, wSOL, withheld fees) */
  closable: boolean;
  why?: string;
}

export function rpcUrl() {
  return (
    process.env.SOLANA_RPC_URL ||
    process.env.NEXT_PUBLIC_SOLANA_RPC_URL ||
    "https://api.mainnet-beta.solana.com"
  );
}

let conn: Connection | null = null;
export function connection() {
  conn ??= new Connection(rpcUrl(), "confirmed");
  return conn;
}

export async function getTokenAccounts(owner: string): Promise<TokenAccount[]> {
  const ownerPk = new PublicKey(owner);
  const c = connection();
  const [legacy, t22] = await Promise.all([
    c.getParsedTokenAccountsByOwner(ownerPk, { programId: TOKEN_PROGRAM_ID }),
    c.getParsedTokenAccountsByOwner(ownerPk, { programId: TOKEN_2022_PROGRAM_ID }),
  ]);
  const out: TokenAccount[] = [];
  for (const [list, program] of [
    [legacy.value, "token"],
    [t22.value, "token-2022"],
  ] as const) {
    for (const { pubkey, account } of list) {
      const info = (account.data as ParsedAccountData).parsed?.info;
      if (!info) continue;
      const ta = info.tokenAmount ?? {};
      let closable = true;
      let why: string | undefined;
      if (info.state === "frozen") {
        closable = false;
        why = "frozen by its creator";
      } else if (info.mint === NATIVE_MINT.toBase58()) {
        closable = false;
        why = "wrapped SOL";
      } else if (
        (info.extensions as { extension: string; state?: { withheldAmount?: number } }[] | undefined)?.some(
          (e) => e.extension === "transferFeeAmount" && (e.state?.withheldAmount ?? 0) > 0,
        )
      ) {
        closable = false;
        why = "has withheld fees";
      }
      out.push({
        pubkey: pubkey.toBase58(),
        mint: info.mint,
        amountRaw: String(ta.amount ?? "0"),
        decimals: Number(ta.decimals ?? 0),
        uiAmount: Number(ta.uiAmount ?? 0),
        lamports: account.lamports,
        program,
        closable,
        why,
      });
    }
  }
  return out;
}
