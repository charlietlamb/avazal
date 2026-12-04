import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { mailAccount } from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { DatabaseActivityLive } from "@avazal/db-client/database-activity";
import { DatabaseConfig } from "@avazal/db-client/database-config";
import { ListenerLive } from "@avazal/db-client/listener-live";
import type { ShareableRef } from "@avazal/schema/access/object-ref";
import { ContactId } from "@avazal/schema/contacts/contacts";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { refusingProxy } from "@avazal/testing/refusing-proxy";
import { sql } from "drizzle-orm";
import { Chunk, Context, Effect, Fiber, Layer, Redacted, Stream } from "effect";
import { encodeHintPayload } from "../src/domain/hint-payload";
import {
  appendEvents,
  MAIL_EVENTS_CHANNEL,
  notifyAccountChanged,
} from "../src/repositories/sync/events";
import {
  type MailHintSignal,
  MailHints,
  MailHintsLive,
} from "../src/services/threads/mail-hints";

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
    "a shared hint reaches only the users it covers, and an org-wide one reaches the whole org but not another org",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const hints = yield* MailHints;
        const toPerson: ShareableRef = {
          _tag: "Contact",
          id: ContactId.make("cnt_shared_person"),
        };
        const toOrg: ShareableRef = {
          _tag: "Contact",
          id: ContactId.make("cnt_shared_org"),
        };
        const changed = (ref: ShareableRef): MailHintSignal => ({
          _tag: "SharedChanged",
          ref,
        });
        const covered = { organizationId: "org_shared", userId: "user_in" };
        const uncovered = { organizationId: "org_shared", userId: "user_out" };
        const elsewhere = { organizationId: "org_other", userId: "user_in" };
        const take = (viewer: typeof covered, n: number) =>
          Effect.flatMap(hints.subscribe(viewer), (stream) =>
            Effect.fork(Stream.runCollect(Stream.take(stream, n)))
          );
        const coveredSeen = yield* take(covered, 2);
        const uncoveredSeen = yield* take(uncovered, 1);
        const elsewhereSeen = yield* take(elsewhere, 1);
        const shared = (ref: ShareableRef, userIds: readonly string[] | null) =>
          Effect.promise(() =>
            db.execute(
              sql`SELECT pg_notify(${MAIL_EVENTS_CHANNEL}, ${encodeHintPayload({
                kind: "shared",
                organizationId: "org_shared",
                userIds,
                ref,
              })})`
            )
          );

        yield* shared(toPerson, ["user_in"]);
        yield* shared(toOrg, null);
        yield* notify("org_other", "user_in", 9);

        expect(Chunk.toReadonlyArray(yield* Fiber.join(coveredSeen))).toEqual([
          changed(toPerson),
          changed(toOrg),
        ]);
        expect(Chunk.toReadonlyArray(yield* Fiber.join(uncoveredSeen))).toEqual(
          [changed(toOrg)]
        );
        expect(Chunk.toReadonlyArray(yield* Fiber.join(elsewhereSeen))).toEqual(
          [{ _tag: "Changed", accountId: "macc_hints", seq: 9 }]
        );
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
