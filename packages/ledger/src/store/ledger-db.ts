import type { Context } from "effect";
import type { LedgerDatabase } from "../db/ledger-database";

export type LedgerDb = Context.Tag.Service<typeof LedgerDatabase>;

export type LedgerReader = Pick<LedgerDb, "execute">;

export type LedgerTx = Parameters<Parameters<LedgerDb["transaction"]>[0]>[0];
