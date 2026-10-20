import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { sql } from "drizzle-orm";
import { Chunk, Effect, Fiber, Layer, Stream } from "effect";
import { MAIL_EVENTS_CHANNEL } from "../src/repositories/events";
import { MailHints, MailHintsLive } from "../src/services/mail-hints";

const Harness = MailHintsLive.pipe(Layer.provideMerge(TestDatabase));

const notify = (organizationId: string, seq: number) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.execute(
        sql`SELECT pg_notify(${MAIL_EVENTS_CHANNEL}, ${JSON.stringify({
          accountId: "macc_hints",
          organizationId,
          seq,
        })})`
      )
    )
  );

const dropListener = Effect.flatMap(Database, (db) =>
  Effect.promise(() =>
    db.execute(
      sql`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND query LIKE ${`LISTEN ${MAIL_EVENTS_CHANNEL}`}`
    )
  )
);

it.live(Harness, 30_000)("MailHintsLive", (it) => {
  it.effect(
    "tells every subscriber to resync after the listener reconnects",
    () =>
      Effect.gen(function* () {
        const hints = yield* MailHints;
        const ours = yield* hints.subscribe("org_ours");
        const theirs = yield* hints.subscribe("org_theirs");
        const received = yield* Effect.fork(
          Stream.runCollect(Stream.take(ours, 3))
        );
        const otherOrg = yield* Effect.fork(
          Stream.runCollect(Stream.take(theirs, 1))
        );

        yield* notify("org_ours", 1);
        yield* Effect.sleep("200 millis");
        yield* dropListener;
        yield* Effect.sleep("2 seconds");
        yield* notify("org_ours", 2);

        expect(Chunk.toReadonlyArray(yield* Fiber.join(received))).toEqual([
          { _tag: "Changed", accountId: "macc_hints", seq: 1 },
          { _tag: "Resync" },
          { _tag: "Changed", accountId: "macc_hints", seq: 2 },
        ]);
        expect(Chunk.toReadonlyArray(yield* Fiber.join(otherOrg))).toEqual([
          { _tag: "Resync" },
        ]);
      }).pipe(Effect.scoped)
  );
});
