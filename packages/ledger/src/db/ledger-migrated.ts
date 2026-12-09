import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Effect, Layer } from "effect";
import { replayMergedPulls } from "../intake/store/merged-pulls-replay";
import { classTable } from "../links/model/relations";
import { seedModel } from "../links/model/seed-model";
import { closeCheckBridges } from "../links/store/check-bridges-repository";
import { reprojectEdgeClasses } from "../links/store/reclassify-repository";
import { refreshHeadClaims } from "../work/store/head-claims-refresh";
import { LedgerDatabase } from "./ledger-database";
import { migrationsFolder, migrationsTable } from "./migrations";

export const reprojectLedgerEdges = Effect.flatMap(LedgerDatabase, (db) =>
  Effect.all(
    [
      reprojectEdgeClasses(db, classTable(seedModel)),
      closeCheckBridges(db),
      refreshHeadClaims(db),
      replayMergedPulls(db),
    ],
    { discard: true }
  )
).pipe(Effect.withSpan("LedgerDatabase.reprojectEdges"));

export const migrateLedger = Effect.flatMap(LedgerDatabase, (db) =>
  Effect.promise(() => migrate(db, { migrationsFolder, ...migrationsTable }))
).pipe(
  Effect.zipRight(reprojectLedgerEdges),
  Effect.withSpan("LedgerDatabase.migrate")
);

export const LedgerMigrated = Layer.effectDiscard(migrateLedger);
