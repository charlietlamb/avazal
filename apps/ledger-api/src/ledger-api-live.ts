import { CryptoLive } from "@avazal/crypto/layers";
import { DatabaseActivityLive } from "@avazal/db-client/database-activity";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { LedgerDataKeyStoreLive } from "@avazal/ledger/db/data-key-store-live";
import { LedgerDatabaseLive } from "@avazal/ledger/db/ledger-database";
import { LinkStoreLive } from "@avazal/ledger/links/store/link-store-live";
import { EventStoreLive } from "@avazal/ledger/store/event-store-live";
import { KeyStoreLive } from "@avazal/ledger/store/keys/key-store-live";
import { UsageStoreLive } from "@avazal/ledger/store/usage/usage-store-live";
import { Layer } from "effect";
import { AuthDatabaseLive } from "./auth/auth-database";
import { CallersLive } from "./auth/callers";
import { LedgerAuthLive } from "./auth/ledger-auth";
import { LedgerGrantsLive } from "./auth/ledger-grants";
import { LedgerAccountsConfigLive, LedgerApiConfigLive } from "./config";
import { DirectoryLive } from "./directory-live";

const ledgerAuthLayer = <R, E, RIn>(database: Layer.Layer<R, E, RIn>) =>
  Layer.mergeAll(LedgerAuthLive, LedgerGrantsLive).pipe(
    Layer.provide(LedgerAccountsConfigLive),
    Layer.provideMerge(AuthDatabaseLive),
    Layer.provideMerge(LedgerApiConfigLive),
    Layer.provide(database)
  );

const storesLayer = <E, R>(
  crypto: Layer.Layer<Layer.Layer.Success<typeof CryptoLive>, E, R>
) =>
  Layer.mergeAll(
    EventStoreLive,
    LinkStoreLive,
    KeyStoreLive,
    UsageStoreLive
  ).pipe(
    Layer.provideMerge(crypto),
    Layer.provide(LedgerDataKeyStoreLive),
    Layer.provideMerge(LedgerDatabaseLive)
  );

export const ledgerApiLayer = <R, E, RIn, CE, CR>(
  database: Layer.Layer<R, E, RIn>,
  crypto: Layer.Layer<Layer.Layer.Success<typeof CryptoLive>, CE, CR>
) =>
  CallersLive.pipe(
    Layer.provideMerge(Layer.mergeAll(storesLayer(crypto), DirectoryLive)),
    Layer.provideMerge(ledgerAuthLayer(database)),
    Layer.provide(database)
  );

export const LedgerApiLive = ledgerApiLayer(
  Layer.merge(DatabaseConfigLive, DatabaseActivityLive),
  CryptoLive
);
