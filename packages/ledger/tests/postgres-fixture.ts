import { randomUUID } from "node:crypto";
import { PgClient } from "@effect/sql-pg";
import { ConfigProvider, Effect, Layer } from "effect";
import type { EventInput, LedgerEvent } from "../src/event";
import { LocalPostgresLive } from "../src/postgres/local";
import { EventStoreLive } from "../src/postgres/store";
import type { WriteResult } from "../src/read";
import { type EventStore, Viewer } from "../src/store";

const config = ConfigProvider.fromEnv().pipe(
  ConfigProvider.orElse(() =>
    ConfigProvider.fromMap(new Map([["LEDGER_SEARCH_KEY", "ledger-test-key"]]))
  )
);
const live = EventStoreLive.pipe(
  Layer.provideMerge(LocalPostgresLive),
  Layer.provide(Layer.setConfigProvider(config))
);

export const newTestOrg = () => `ledger-test-${randomUUID()}`;

export const runPostgres = <A, E>(
  testCase: Effect.Effect<A, E, EventStore | PgClient.PgClient | Viewer>
) =>
  testCase.pipe(
    Effect.provideService(Viewer, { orgId: newTestOrg() }),
    Effect.provide(live),
    Effect.runPromise
  );

export const eventInput = (
  name: string,
  input?: Partial<EventInput>
): EventInput => ({
  type: "test.event",
  subject: `test:${name}`,
  title: name,
  occurredAt: "2025-01-10T00:00:00Z",
  idempotencyKey: name,
  ...input,
});

type WriteItem = (typeof WriteResult.Type)["items"][number];

export const createdEvent = (item: WriteItem | undefined): LedgerEvent => {
  if (item?.status !== "created") {
    throw new Error(`Expected a created event, got ${JSON.stringify(item)}`);
  }
  return item.event;
};

export const pauseSource = (sourceId: string) =>
  Effect.gen(function* () {
    const sql = yield* PgClient.PgClient;
    const { orgId } = yield* Viewer;
    yield* sql`UPDATE ledger.sources SET enabled = false WHERE org_id = ${orgId} AND id = ${sourceId}`;
  });
