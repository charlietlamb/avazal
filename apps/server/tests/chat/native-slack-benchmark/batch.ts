import { Database } from "@avazal/db/client";
import { nativeSlackInbox } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { and, eq, inArray } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { makeNativeSlackInboxRecovery } from "../../../src/chat/native-slack-inbox-recovery";
import { NativeSlackInboxStore } from "../../../src/repositories/native-slack-inbox-store";
import { SLACK } from "../chat-write-harness";
import { signedDelivery } from "../native-slack-inbox-harness";
import { measureIn, timed } from "./measure";
import { makeWorker, readRunCounts, requireCount } from "./runner";
import { NO_MATCH_CHANNEL, RULES, type seedWorld } from "./world";

type World = Effect.Effect.Success<typeof seedWorld>;
type Kind = "no-match" | "forward" | "model" | "recovery";

export const makeBatch = Effect.gen(function* () {
  const db = yield* Database;
  const fake = yield* SlackFake;
  const inbox = yield* NativeSlackInboxStore;
  const sweep = yield* makeNativeSlackInboxRecovery;
  const worker = makeWorker();
  let sequence = 0;

  const measure = measureIn(db);

  return (world: World, kind: Kind, size: number, replayCount = 0) =>
    Effect.gen(function* () {
      worker.runs.clear();
      const modelBefore = worker.calls.model;
      const startedAt = new Date(yield* Clock.currentTimeMillis);
      const requests = yield* Effect.forEach(Array.from({ length: size }), () =>
        Effect.gen(function* () {
          sequence += 1;
          const posted = yield* fake.post({
            channel: kind === "no-match" ? NO_MATCH_CHANNEL : SLACK.general,
            user: SLACK.bob,
            text: `Checkout incident ${sequence}: payments stalled after the release.`,
          });
          return {
            id: posted.envelope.event_id,
            deliver: yield* signedDelivery(JSON.stringify(posted.envelope)),
          };
        })
      );
      const accepts = ({ deliver }: (typeof requests)[number]) =>
        timed(deliver).pipe(
          Effect.map(({ ms, value }) => {
            requireCount("signed webhook status", value.status, 200);
            return ms;
          })
        );
      const send = (events: typeof requests) =>
        measure(Effect.forEach(events, accepts, { concurrency: "unbounded" }));
      const intake = yield* send(requests);
      const identities = and(
        eq(nativeSlackInbox.workspaceId, world.workspaceId),
        inArray(
          nativeSlackInbox.deliveryId,
          requests.map(({ id }) => id)
        )
      );
      const entries = Effect.promise(() =>
        db.select().from(nativeSlackInbox).where(identities)
      );

      const assertPending = (expected: number) =>
        Effect.map(entries, (rows) => {
          requireCount("durable inbox rows", rows.length, size);
          requireCount(
            "pending inbox rows",
            rows.filter(({ payload }) => payload !== null).length,
            expected
          );
        });
      const readRuns = readRunCounts(db, startedAt);
      yield* assertPending(size);
      if (kind === "recovery") {
        requireCount("abandoned leases", (yield* inbox.claim()).length, size);
        yield* sweep;
        yield* assertPending(size);
        requireCount(
          "premature admissions under a live lease",
          (yield* readRuns).total,
          0
        );
        yield* Effect.promise(() =>
          db
            .update(nativeSlackInbox)
            .set({ availableAt: new Date(0) })
            .where(identities)
        );
      }

      const admission = yield* measure(sweep);
      yield* assertPending(0);
      const runCount = kind === "no-match" ? 0 : RULES * size;
      requireCount("native run admissions", (yield* readRuns).total, runCount);
      const delivery =
        runCount === 0
          ? null
          : yield* measure(worker.drain(readRuns, runCount));
      const modelCalls = worker.calls.model - modelBefore;
      requireCount("model calls", modelCalls, kind === "model" ? runCount : 0);

      const replay = yield* send(
        Array.from({ length: replayCount }, () => requests).flat()
      );
      yield* assertPending(0);
      requireCount(
        "replay has no extra runs",
        (yield* readRuns).total,
        runCount
      );
      return { intake, replay, runCount, modelCalls, admission, delivery };
    });
});
