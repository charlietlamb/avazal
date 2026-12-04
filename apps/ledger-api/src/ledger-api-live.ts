import { DatabaseActivityLive } from "@avazal/db-client/database-activity";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { Layer } from "effect";
import { AuthDatabaseLive } from "./auth/auth-database";
import { LedgerAuthLive } from "./auth/ledger-auth";
import { LedgerGrantsLive } from "./auth/ledger-grants";
import { LedgerAccountsConfigLive, LedgerApiConfigLive } from "./config";

export const ledgerAuthLayer = <R, E, RIn>(database: Layer.Layer<R, E, RIn>) =>
  Layer.mergeAll(LedgerAuthLive, LedgerGrantsLive).pipe(
    Layer.provide(LedgerAccountsConfigLive),
    Layer.provideMerge(AuthDatabaseLive),
    Layer.provideMerge(LedgerApiConfigLive),
    Layer.provide(database)
  );

export const LedgerApiLive = ledgerAuthLayer(
  Layer.merge(DatabaseConfigLive, DatabaseActivityLive)
);
