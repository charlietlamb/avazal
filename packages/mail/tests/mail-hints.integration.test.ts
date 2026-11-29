import { expect } from "bun:test";
import { DatabaseActivityLive } from "@avazal/db/activity";
import { Database } from "@avazal/db/client";
import { DatabaseConfig } from "@avazal/db/config";
import { ListenerLive } from "@avazal/db/listen";
import { mailAccount } from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { seedMember, seedOrganization } from "@avazal/testing/fixtures";
import { refusingProxy } from "@avazal/testing/refusing-proxy";
import { TestDatabase } from "@avazal/testing/test-database";
import { sql } from "drizzle-orm";
import { Chunk, Context, Effect, Fiber, Layer, Redacted, Stream } from "effect";
import {
  appendEvents,
  MAIL_EVENTS_CHANNEL,
  notifyAccountChanged,
} from "../src/repositories/sync/events";
import { MailHints, MailHintsLive } from "../src/services/threads/mail-hints";

const Harness = MailHintsLive.pipe(Layer.provideMerge(TestDatabase));

const notify = (organizationId: string, userId: string, seq: number) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.execute(
        sql`SELECT pg_notify(${MAIL_EVENTS_CHANNEL}, ${JSON.stringify({
          accountId: "macc_hints",
          organizationId,
          userId,
          seq,
        })})`
      )
    )
  );

const dropListener = Effect.flatMap(Database, (db) =>
  Effect.promise(() =>
    db.execute(
      sql`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND query LIKE 'LISTEN %'`
    )
  ).pipe(
    Effect.zipRight(Effect.sleep("500 millis")),
    Effect.zipRight(Effect.promise(() => db.execute(sql`SELECT 1`)))
  )
);

const hintsThrough = (url: string) =>
  Layer.build(
    MailHintsLive.pipe(
      Layer.provide(
        ListenerLive.pipe(
          Layer.provide(
            Layer.merge(
              Layer.succeed(DatabaseConfig, { url: Redacted.make(url) }),
              DatabaseActivityLive
            )
          )
        )
      )
    )
  ).pipe(Effect.map(Context.get(MailHints)));

const seedAccount = (owner: { organizationId: string; userId: string }) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const accountId = `macc_${owner.userId}` as MailAccountId;
      await db.insert(mailAccount).values({
        id: accountId,
        organizationId: owner.organizationId,
        userId: owner.userId,
        provider: "gmail",
        email: `${owner.userId}@example.com`,
        status: "Live",
        createdAt: new Date(0),
        updatedAt: new Date(0),
      });
      return accountId;
    })
  );

const threadChanged = (organizationId: string, accountId: MailAccountId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.transaction((tx) =>
        appendEvents(
          tx,
          { accountId, organizationId },
          [{ _tag: "thread.changed", accountId, threadId: "mthr_hint" }],
          new Date(0)
        )
      )
    )
  );

const calendarChanged = (organizationId: string, accountId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.transaction((tx) =>
        notifyAccountChanged(tx, {
          kind: "calendar",
          accountId,
          organizationId,
        })
      )
    )
  );

it.live(Harness, 30_000)("MailHintsLive", (it) => {
  it.effect("keeps a colleague's mailbox hints out of the stream", () =>
    Effect.gen(function* () {
      const hints = yield* MailHints;
      const viewer = yield* seedOrganization("hints_viewer");
      const colleague = {
        organizationId: viewer.organizationId,
        userId: (yield* seedMember(viewer.organizationId, "hints_colleague"))
          .userId,
      };
      const viewerAccount = yield* seedAccount(viewer);
      const colleagueAccount = yield* seedAccount(colleague);
      const stream = yield* hints.subscribe(viewer);
      const received = yield* Effect.fork(
        Stream.runCollect(Stream.take(stream, 2))
      );

      yield* threadChanged(viewer.organizationId, colleagueAccount);
      yield* threadChanged(viewer.organizationId, viewerAccount);
      yield* calendarChanged(viewer.organizationId, colleagueAccount);
      yield* calendarChanged(viewer.organizationId, viewerAccount);

      expect(Chunk.toReadonlyArray(yield* Fiber.join(received))).toEqual([
        { _tag: "Changed", accountId: viewerAccount, seq: 1 },
        { _tag: "CalendarChanged", accountId: viewerAccount },
      ]);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "tells every subscriber to resync after the listener reconnects",
    () =>
      Effect.gen(function* () {
        const hints = yield* MailHints;
        const ours = yield* hints.subscribe({
          organizationId: "org_ours",
          userId: "user_ours",
        });
        const theirs = yield* hints.subscribe({
          organizationId: "org_theirs",
          userId: "user_theirs",
        });
        const received = yield* Effect.fork(
          Stream.runCollect(Stream.take(ours, 3))
        );
        const otherOrg = yield* Effect.fork(
          Stream.runCollect(Stream.take(theirs, 1))
        );

        yield* notify("org_ours", "user_ours", 1);
        yield* Effect.sleep("200 millis");
        yield* dropListener;
        yield* Effect.sleep("2 seconds");
        yield* notify("org_ours", "user_ours", 2);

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

  it.effect("starts once a refused first connect is retried", () =>
    Effect.gen(function* () {
      const config = yield* DatabaseConfig;
      const proxy = yield* refusingProxy(Redacted.value(config.url), 1);
      const hints = yield* hintsThrough(proxy.url);
      const stream = yield* hints.subscribe({
        organizationId: "org_retry",
        userId: "user_retry",
      });
      const received = yield* Effect.fork(
        Stream.runCollect(Stream.take(stream, 1))
      );

      yield* notify("org_retry", "user_retry", 7);

      expect(Chunk.toReadonlyArray(yield* Fiber.join(received))).toEqual([
        { _tag: "Changed", accountId: "macc_hints", seq: 7 },
      ]);
      expect(proxy.refused()).toBe(1);
    }).pipe(Effect.scoped)
  );
});
