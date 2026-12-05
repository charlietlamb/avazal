import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { Effect, Layer } from "effect";
import { LedgerDatabaseLive } from "../src/db/ledger-database";
import { reprojectLedgerEdges } from "../src/db/ledger-migrated";

await Effect.runPromise(
  reprojectLedgerEdges.pipe(
    Effect.provide(LedgerDatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
  )
);
