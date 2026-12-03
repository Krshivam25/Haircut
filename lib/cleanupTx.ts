import {
  ComputeBudgetProgram,
  PublicKey,
  TransactionMessage,
  VersionedTransaction,
  type TransactionInstruction,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  createBurnCheckedInstruction,
  createCloseAccountInstruction,
} from "@solana/spl-token";

export interface CleanupAccount {
  pubkey: string;
  mint: string;
  amountRaw: string;
  decimals: number;
  lamports: number;
  program: "token" | "token-2022";
}

/** Accounts per transaction: burn + close is 2 instructions and ~2 unique keys each. */
export const BATCH_SIZE = 8;
export const CU_PER_ACCOUNT = 12_000;
export const PRIORITY_MICROLAMPORTS = 20_000;
export const BASE_FEE_LAMPORTS = 5_000;

export function batches<T>(items: T[], size = BATCH_SIZE): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** burnChecked (only if there's a balance) then closeAccount, refunding rent to the owner. */
export function accountInstructions(owner: PublicKey, a: CleanupAccount): TransactionInstruction[] {
  const programId = a.program === "token-2022" ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID;
  const account = new PublicKey(a.pubkey);
  const ixs: TransactionInstruction[] = [];
  if (BigInt(a.amountRaw) > BigInt(0)) {
    ixs.push(
      createBurnCheckedInstruction(
        account,
        new PublicKey(a.mint),
        owner,
        BigInt(a.amountRaw),
        a.decimals,
        [],
        programId,
      ),
    );
  }
  ixs.push(createCloseAccountInstruction(account, owner, owner, [], programId));
  return ixs;
}

export function computeUnits(n: number) {
  return 5_000 + n * CU_PER_ACCOUNT;
}

export function feeLamports(n: number) {
  return BASE_FEE_LAMPORTS + Math.ceil((computeUnits(n) * PRIORITY_MICROLAMPORTS) / 1_000_000);
}

export function buildCleanupTx(
  owner: PublicKey,
  accounts: CleanupAccount[],
  recentBlockhash: string,
): VersionedTransaction {
  const ixs: TransactionInstruction[] = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: computeUnits(accounts.length) }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: PRIORITY_MICROLAMPORTS }),
    ...accounts.flatMap((a) => accountInstructions(owner, a)),
  ];
  const msg = new TransactionMessage({
    payerKey: owner,
    recentBlockhash,
    instructions: ixs,
  }).compileToV0Message();
  return new VersionedTransaction(msg);
}

export function summarize(accounts: CleanupAccount[]) {
  const txCount = batches(accounts).length;
  const rentLamports = accounts.reduce((s, a) => s + a.lamports, 0);
  const fees = batches(accounts).reduce((s, b) => s + feeLamports(b.length), 0);
  const burned = accounts.filter((a) => BigInt(a.amountRaw) > BigInt(0)).length;
  return {
    txCount,
    accounts: accounts.length,
    burned,
    closedOnly: accounts.length - burned,
    rentLamports,
    feeLamports: fees,
    netLamports: rentLamports - fees,
  };
}
