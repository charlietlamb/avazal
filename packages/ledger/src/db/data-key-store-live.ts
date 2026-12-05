import { DataKeyStore } from "@avazal/crypto/keys/data-keys/data-key-store";
import { sqlDataKeyStore } from "@avazal/crypto/keys/data-keys/sql-data-key-store";
import { Effect, Layer } from "effect";
import { LedgerDatabase } from "./ledger-database";
import { dataKeys } from "./tables/data-keys";

export const LedgerDataKeyStoreLive = Layer.effect(
  DataKeyStore,
  Effect.map(LedgerDatabase, (db) => sqlDataKeyStore(db, dataKeys))
);
