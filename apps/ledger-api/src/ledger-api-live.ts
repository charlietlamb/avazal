import { DatabaseActivityLive } from "@avazal/db-client/database-activity";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { Layer } from "effect";
import { AuthDatabaseLive } from "./auth/auth-database";
import { LedgerAuthLive } from "./auth/ledger-auth";
import { LedgerGrantsLive } from "./auth/ledger-grants";
import { MagicLinksLive } from "./auth/magic-links";
import { LedgerAccountsConfigLive, LedgerApiConfigLive } from "./config";

export const ledgerAuthLayer = <R, E>(
  database: Layer.Layer<R, E>,
  magicLinks = MagicLinksLive
) =>
  Layer.mergeAll(LedgerAuthLive, LedgerGrantsLive).pipe(
    Layer.provide(Layer.merge(magicLinks, LedgerAccountsConfigLive)),
    Layer.provideMerge(AuthDatabaseLive),
    Layer.provideMerge(LedgerApiConfigLive),
    Layer.provide(database)
  );

export const LedgerApiLive = ledgerAuthLayer(
  Layer.merge(DatabaseConfigLive, DatabaseActivityLive)
);
