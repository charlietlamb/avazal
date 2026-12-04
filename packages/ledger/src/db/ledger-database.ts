import { DatabaseActivityLive } from "@avazal/db-client/database-activity";
import { ListenerLive } from "@avazal/db-client/listener-live";
import { makeDatabase } from "@avazal/db-client/make-database";
import { Context, type Effect, Layer } from "effect";

const make = makeDatabase({});

export class LedgerDatabase extends Context.Tag(
  "@avazal/ledger/LedgerDatabase"
)<LedgerDatabase, Effect.Effect.Success<typeof make>>() {}

export const LedgerDatabaseLive = Layer.scoped(LedgerDatabase, make).pipe(
  Layer.provideMerge(ListenerLive),
  Layer.provideMerge(DatabaseActivityLive)
);
