import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import {
  Deferred,
  Effect,
  Fiber,
  Layer,
  Option,
  TestClock,
  TestContext,
} from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { IntakeStore } from "../../src/intake/store/intake-store";
import { SourceId } from "../../src/schema/ids";
import {
  BackfillRunner,
  BackfillRunnerLive,
} from "../../src/sources/slack/backfill/backfill-runner";
import { WipeJobs } from "../../src/sources/slack/purge/wipe-jobs";
import { SlackPurgeStore } from "../../src/sources/slack/store/slack-purge-store";
import { SlackTargets } from "../../src/sources/slack/targets/slack-targets";
import { nowMillis } from "../support/test-intake";
import {
  actors,
  bodyOf,
  deliver,
  deliveryRows,
  drain,
  eventRows,
  fake,
  installWorkspace,
  RUN,
  slackLayer,
  slackTs,
} from "../support/test-slack";
import { rows } from "../support/test-store";

const ADMIN = { label: "@ada", role: "admin", userId: "usr_admin" } as const;
const SETTLE_MS = 100;

interface Page {
  readonly messages: readonly object[];
  readonly next?: string;
}

const paged = (pages: Readonly<Record<string, Page>>, throttleOnce = 0) =>
  (() => {
    let throttled = false;
    return (call: { params: URLSearchParams }) => {
      if (throttleOnce > 0 && !throttled) {
        throttled = true;
        return {
          body: { ok: false, error: "ratelimited" },
          status: 429,
          headers: { "retry-after": String(throttleOnce) },
        };
      }
      const page = pages[call.params.get("cursor") ?? "first"];
      return {
        body: {
          ok: true,
          messages: page?.messages ?? [],
          response_metadata: { next_cursor: page?.next ?? "" },
        },
      };
    };
  })();

const post = (ts: string, text: string, extra: object = {}) => ({
  ts,
  user: "UAUTHOR",
  text,
  ...extra,
});

const settle = Effect.promise(
  () => new Promise<void>((resolve) => setTimeout(resolve, SETTLE_MS))
);

const step = Effect.gen(function* () {
  const runner = yield* BackfillRunner;
  const fiber = yield* Effect.fork(runner.runOnce);
  let minutes = 0;
  yield* settle;
  while (Option.isNone(yield* Fiber.poll(fiber))) {
    yield* TestClock.adjust("1 minute");
    minutes += 1;
    yield* settle;
  }
  yield* Fiber.join(fiber);
  return minutes;
});

const start = (name: string, channel: string) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(Date.now());
    fake.calls.length = 0;
    fake.handlers.clear();
    actors.set("UADMIN", ADMIN);
    fake.channels.set(channel, {
      id: channel,
      name: channel.toLowerCase(),
      topic: "",
      isPrivate: false,
      isShared: false,
    });
    const org = `org_slack_${name}_${RUN}`;
    const workspace = yield* installWorkspace(org);
    const targets = yield* SlackTargets;
    return { org, workspace, targets, at: yield* nowMillis };
  });

const callsOf = (method: string) =>
  fake.calls.filter((call) => call.method === method);

const backfillRow = (org: string) =>
  rows<{
    state: string;
    pages: number;
    history_cursor: string | null;
    history_done: boolean;
    reply_cursor: string | null;
  }>(
    sql`select state, pages, history_cursor, history_done, reply_cursor from ledger.slack_backfills where org_id = ${org}`
  ).pipe(Effect.map((found) => found[0]));

const logical = (org: string, suffix: string) =>
  rows<{ id: string }>(
    sql`select e.id from ledger.events e join ledger.current_versions v on v.org_id = e.org_id and v.event_id = e.id and v.until_seq is null where e.org_id = ${org} and e.logical_id like ${`%${suffix}`}`
  );

it.live(slackLayer)("slack backfill", (test) => {
  test.effect(
    "Backfill at Tier 1 reads newest first, follows a 40-reply thread over three pages and honours Retry-After",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets, at } = yield* start("tier1", "CBF1");
        const newest = slackTs(at, 30);
        const middle = slackTs(at, 20);
        const oldest = slackTs(at, 10);
        const replyTs = (index: number) => slackTs(at, 100 + index);
        const replies = Array.from({ length: 40 }, (_, index) =>
          post(replyTs(index + 1), `reply ${index + 1}`, { thread_ts: newest })
        );
        const parent = post(newest, "newest root", { reply_count: 40 });
        fake.handlers.set(
          "conversations.history",
          paged(
            {
              first: { messages: [parent, post(middle, "middle")], next: "h2" },
              h2: { messages: [post(oldest, "oldest")] },
            },
            90
          )
        );
        fake.handlers.set(
          "conversations.replies",
          paged({
            first: { messages: [parent, ...replies.slice(0, 14)], next: "r2" },
            r2: { messages: replies.slice(14, 29), next: "r3" },
            r3: { messages: replies.slice(29) },
          })
        );
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CBF1",
          backfillDays: 7,
        });
        const minutes: number[] = [];
        for (let index = 0; index < 5; index += 1) {
          minutes.push(yield* step);
        }
        expect(yield* step).toBe(0);
        expect(minutes[0]).toBe(2);
        const gaps = (method: string) =>
          callsOf(method).flatMap((call, index, all) =>
            index === 0 ? [] : [call.at - (all[index - 1]?.at ?? 0)]
          );
        expect(callsOf("conversations.history")).toHaveLength(3);
        expect(
          gaps("conversations.history").every((gap) => gap >= 60_000)
        ).toBe(true);
        expect(
          gaps("conversations.replies").every((gap) => gap >= 60_000)
        ).toBe(true);
        expect(callsOf("conversations.history")[0]?.params.get("limit")).toBe(
          "15"
        );
        expect(
          callsOf("conversations.replies").map((call) =>
            call.params.get("cursor")
          )
        ).toEqual([null, "r2", "r3"]);
        expect(yield* backfillRow(org)).toMatchObject({
          state: "done",
          pages: 5,
        });
        yield* drain;
        const events = yield* eventRows(org);
        const posted = events.filter(
          (row) => row.type === "slack.message.posted"
        );
        expect(posted).toHaveLength(43);
        const fetched = yield* rows<{ message_keys: string[] }>(
          sql`select message_keys from ledger.deliveries where org_id = ${org} and batch_id is not null order by received_at`
        );
        expect(fetched.slice(0, 2).map((row) => row.message_keys)).toEqual([
          [`CBF1:${newest}`, `CBF1:${middle}`],
          [`CBF1:${oldest}`],
        ]);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "A kill mid-batch resumes from the stored cursor, and live events during it dedupe by logical id",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets, at } = yield* start("resume", "CBF2");
        const top = slackTs(at, 2);
        const older = slackTs(at, 1);
        fake.handlers.set(
          "conversations.history",
          paged({
            first: { messages: [post(top, "same post")], next: "h2" },
            h2: { messages: [post(older, "older")] },
          })
        );
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CBF2",
          backfillDays: 7,
        });
        const runner = yield* BackfillRunner;
        yield* step;
        expect((yield* backfillRow(org))?.history_cursor).toBe("h2");
        const killed = yield* Effect.fork(runner.runOnce);
        yield* settle;
        yield* Fiber.interrupt(killed);
        expect(callsOf("conversations.history")).toHaveLength(1);
        yield* deliver(
          workspace,
          {
            type: "message",
            channel: "CBF2",
            channel_type: "channel",
            ts: top,
            user: "UAUTHOR",
            text: "same post",
          },
          { nowMillis: at }
        );
        yield* step;
        expect(
          callsOf("conversations.history").map((call) =>
            call.params.get("cursor")
          )
        ).toEqual([null, "h2"]);
        expect((yield* backfillRow(org))?.state).toBe("done");
        yield* drain;
        expect(yield* logical(org, `CBF2:${top}`)).toHaveLength(1);
        expect(
          (yield* eventRows(org)).filter(
            (row) => row.type === "slack.message.posted"
          )
        ).toHaveLength(2);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "A duplicate page can advance the checkpoint without a delayed worker rewinding it",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets, at } = yield* start("overlap", "CBF9");
        fake.handlers.set(
          "conversations.history",
          paged({
            first: { messages: [post(slackTs(at, 3), "first")], next: "h2" },
            h2: { messages: [post(slackTs(at, 2), "second")], next: "h3" },
            h3: { messages: [post(slackTs(at, 1), "third")] },
          })
        );
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CBF9",
          backfillDays: 7,
        });

        const intake = yield* IntakeStore;
        const accepted = yield* Deferred.make<void>();
        const resume = yield* Deferred.make<void>();
        const delayed = yield* Effect.fork(
          Effect.flatMap(BackfillRunner, (runner) => runner.runOnce).pipe(
            Effect.provide(
              BackfillRunnerLive.pipe(
                Layer.provide(
                  Layer.succeed(IntakeStore, {
                    ...intake,
                    store: (orgId, delivery) =>
                      intake
                        .store(orgId, delivery)
                        .pipe(
                          Effect.tap(() =>
                            Deferred.succeed(accepted, undefined).pipe(
                              Effect.zipRight(Deferred.await(resume))
                            )
                          )
                        ),
                  })
                )
              )
            )
          )
        );
        yield* Deferred.await(accepted);
        expect(yield* deliveryRows(org)).toHaveLength(1);
        expect(yield* backfillRow(org)).toMatchObject({ pages: 0 });

        yield* step;
        expect(yield* deliveryRows(org)).toHaveLength(1);
        expect(yield* backfillRow(org)).toMatchObject({
          pages: 1,
          history_cursor: "h2",
        });
        yield* step;
        yield* Deferred.succeed(resume, undefined);
        yield* Fiber.join(delayed);
        expect(yield* backfillRow(org)).toMatchObject({
          state: "running",
          pages: 2,
          history_cursor: "h3",
        });
        yield* step;
        expect(yield* backfillRow(org)).toMatchObject({
          state: "done",
          pages: 3,
        });
        expect(yield* deliveryRows(org)).toHaveLength(3);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "Dropped history and replies pages leave their checkpoints intact for the next sweep",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets, at } = yield* start("dropped", "CBF8");
        const root = slackTs(at, 1);
        const parent = post(root, "thread root", { reply_count: 2 });
        const reply = (offset: number) =>
          post(slackTs(at, offset), `reply ${offset}`, { thread_ts: root });
        fake.handlers.set(
          "conversations.history",
          paged({ first: { messages: [parent] } })
        );
        fake.handlers.set(
          "conversations.replies",
          paged({
            first: { messages: [parent, reply(2)], next: "r2" },
            r2: { messages: [reply(3)] },
          })
        );
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CBF8",
          backfillDays: 7,
        });

        const intake = yield* IntakeStore;
        let eraseRaces = 0;
        let dropReply = true;
        const recover = step.pipe(
          Effect.provide(
            BackfillRunnerLive.pipe(
              Layer.provide(
                Layer.succeed(IntakeStore, {
                  ...intake,
                  store: (orgId, delivery) => {
                    if (
                      delivery.deliveryKey.endsWith(":history:first") &&
                      eraseRaces < 6
                    ) {
                      eraseRaces += 1;
                      return Effect.succeed({
                        _tag: "dropped",
                        reason: "erased",
                      });
                    }
                    if (delivery.deliveryKey.endsWith(":r2") && dropReply) {
                      dropReply = false;
                      return Effect.succeed({
                        _tag: "dropped",
                        reason: "unchosen",
                      });
                    }
                    return intake.store(orgId, delivery);
                  },
                })
              )
            )
          )
        );

        yield* recover;
        expect(eraseRaces).toBe(6);
        expect(yield* backfillRow(org)).toEqual({
          state: "running",
          pages: 0,
          history_cursor: null,
          history_done: false,
          reply_cursor: null,
        });
        yield* recover;
        yield* recover;
        yield* recover;
        expect(yield* backfillRow(org)).toMatchObject({
          state: "running",
          pages: 2,
          reply_cursor: "r2",
        });
        yield* recover;
        expect(yield* backfillRow(org)).toMatchObject({
          state: "done",
          pages: 3,
        });
        expect(yield* deliveryRows(org)).toHaveLength(3);
        expect(
          callsOf("conversations.replies").map((call) =>
            call.params.get("cursor")
          )
        ).toEqual([null, "r2", "r2"]);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "A backfill page fetched after a delete is stored without the erased message",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets, at } = yield* start(
          "erasedpage",
          "CBF3"
        );
        const erased = slackTs(at, 1);
        const erasedPost = post(erased, "walrus secret", { reply_count: null });
        const live = slackTs(at, 2);
        const purge = yield* SlackPurgeStore;
        fake.handlers.set(
          "conversations.history",
          paged({
            first: { messages: [erasedPost], next: "h2" },
            h2: {
              messages: [post(live, "keeper"), erasedPost],
            },
          })
        );
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CBF3",
          backfillDays: 7,
        });
        yield* purge.eraseMessage(
          org,
          workspace.sourceId,
          "CBF3",
          `CBF3:${erased}`
        );
        yield* step;
        expect(yield* backfillRow(org)).toMatchObject({
          state: "running",
          pages: 1,
          history_cursor: "h2",
        });
        expect(yield* deliveryRows(org)).toHaveLength(0);
        yield* step;
        yield* drain;
        const stored = yield* rows<{ message_keys: string[] }>(
          sql`select message_keys from ledger.deliveries where org_id = ${org} and batch_id is not null`
        );
        expect(stored).toEqual([{ message_keys: [`CBF3:${live}`] }]);
        expect((yield* logical(org, `CBF3:${erased}`)).length).toBe(0);
        expect((yield* bodyOf(org, `CBF3:${live}`)).text).toBe("keeper");
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect("A backfill page that lands before a delete is wiped by it", () =>
    Effect.gen(function* () {
      const { org, workspace, targets, at } = yield* start("pagewipe", "CBF4");
      const doomed = slackTs(at, 1);
      fake.handlers.set(
        "conversations.history",
        paged({ first: { messages: [post(doomed, "walrus secret")] } })
      );
      yield* targets.choose(org, workspace.sourceId, ADMIN, {
        channel: "CBF4",
        backfillDays: 7,
      });
      yield* step;
      yield* drain;
      yield* deliver(
        workspace,
        {
          type: "message",
          subtype: "message_deleted",
          channel: "CBF4",
          channel_type: "channel",
          ts: slackTs(at, 2),
          deleted_ts: doomed,
          previous_message: { ts: doomed, user: "UAUTHOR" },
        },
        { nowMillis: at }
      );
      yield* drain;
      yield* (yield* WipeJobs).runOnce;
      expect((yield* bodyOf(org, `CBF4:${doomed}`)).text).toBeUndefined();
      expect(
        (yield* deliveryRows(org)).filter((row) => row.payload !== null)
      ).toEqual([]);
    }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "A page fetched under one selection and accepted after a reselection is dropped",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets, at } = yield* start(
          "stalepage",
          "CBF6"
        );
        const intake = yield* IntakeStore;
        const pageOf = (batchId: string, generation: number, text: string) =>
          intake.store(org, {
            sourceId: SourceId.make(workspace.sourceId),
            batchId,
            deliveryKey: `backfill:${batchId}:history:first`,
            target: "CBF6",
            targetGeneration: generation,
            messageKeys: [`CBF6:${slackTs(at, 1)}`],
            payload: {
              headers: {},
              body: JSON.stringify({ text }),
            },
          });
        const batchOf = rows<{ batch_id: string; generation: number }>(
          sql`select batch_id, generation from ledger.slack_backfills where org_id = ${org} order by generation desc limit 1`
        ).pipe(Effect.map((found) => found[0]));
        const choose = targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CBF6",
          backfillDays: 7,
        });

        yield* choose;
        const inFlight = yield* batchOf;
        yield* targets.deselect(org, workspace.sourceId, ADMIN, "CBF6");
        yield* choose;
        const current = yield* batchOf;
        expect(current?.generation).toBeGreaterThan(inFlight?.generation ?? 0);

        const stale = yield* pageOf(
          inFlight?.batch_id ?? "",
          inFlight?.generation ?? 0,
          "stale"
        );
        const fresh = yield* pageOf(
          current?.batch_id ?? "",
          current?.generation ?? 0,
          "fresh"
        );
        expect([stale._tag, fresh._tag]).toEqual(["dropped", "accepted"]);
        expect(stale).toEqual({ _tag: "dropped", reason: "stale_generation" });
        expect(
          (yield* deliveryRows(org)).filter((row) => row.payload !== null)
        ).toHaveLength(1);
        yield* targets.deselect(org, workspace.sourceId, ADMIN, "CBF6");
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "A page that waits on a reselection's target lock is judged on the reselected generation",
    () =>
      Effect.gen(function* () {
        const { org, workspace, targets } = yield* start("lockedpage", "CBF7");
        yield* targets.choose(org, workspace.sourceId, ADMIN, {
          channel: "CBF7",
          backfillDays: 7,
        });
        const [target] = yield* rows<{ generation: number }>(
          sql`select generation from ledger.source_targets where org_id = ${org} and target = 'CBF7'`
        );
        const db = yield* LedgerDatabase;
        const intake = yield* IntakeStore;
        let proceed: () => void = () => undefined;
        let locked: () => void = () => undefined;
        const mayCommit = new Promise<void>((resolve) => {
          proceed = resolve;
        });
        const holding = new Promise<void>((resolve) => {
          locked = resolve;
        });
        const reselect = db.transaction(async (tx) => {
          await tx.execute(
            sql`select 1 from ledger.source_targets where org_id = ${org} and target = 'CBF7' for update`
          );
          locked();
          await mayCommit;
          await tx.execute(
            sql`update ledger.source_targets set generation = generation + 1 where org_id = ${org} and target = 'CBF7'`
          );
        });
        yield* Effect.promise(() => holding);
        const page = yield* Effect.fork(
          intake.store(org, {
            sourceId: SourceId.make(workspace.sourceId),
            batchId: "lockedpage",
            deliveryKey: "backfill:lockedpage:history:first",
            target: "CBF7",
            targetGeneration: target?.generation ?? 0,
            messageKeys: ["CBF7:1"],
            payload: { headers: {}, body: JSON.stringify({ text: "late" }) },
          })
        );
        yield* settle;
        proceed();
        yield* Effect.promise(() => reselect);
        expect(yield* Fiber.join(page)).toEqual({
          _tag: "dropped",
          reason: "stale_generation",
        });
        yield* targets.deselect(org, workspace.sourceId, ADMIN, "CBF7");
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect("Deselecting a channel stops its running backfill", () =>
    Effect.gen(function* () {
      const { org, workspace, targets } = yield* start("stopped", "CBF5");
      yield* targets.choose(org, workspace.sourceId, ADMIN, {
        channel: "CBF5",
        backfillDays: 30,
      });
      yield* targets.deselect(org, workspace.sourceId, ADMIN, "CBF5");
      const runner = yield* BackfillRunner;
      expect(yield* runner.runOnce).toBe(0);
      expect((yield* backfillRow(org))?.state).toBe("stopped");
    }).pipe(Effect.provide(TestContext.TestContext))
  );
});
