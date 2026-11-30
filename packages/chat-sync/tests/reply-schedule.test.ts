import { expect } from "bun:test";
import type { ChatJob } from "@avazal/chat/domain/jobs";
import { RateBudgets } from "@avazal/chat/repositories/rate-budgets";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { RateLimited } from "@avazal/schema/providers/errors";
import { it } from "@avazal/testing/effect-test";
import { Clock, Duration, Effect, TestClock } from "effect";
import { ChatJobs } from "../src/services/chat-jobs";
import {
  REPLIES_HORIZON,
  scheduleReplies,
  THROTTLED_REPLIES_EVERY,
} from "../src/services/reply-schedule";

const workspaceId = ChatWorkspaceId.make("chws_autumn");
const EVERY_MS = Duration.toMillis(THROTTLED_REPLIES_EVERY);
const SLOTS = Math.floor(Duration.toMillis(REPLIES_HORIZON) / EVERY_MS) + 1;

const replies = (rootId: number): ChatJob => ({
  _tag: "ChatFetchReplies",
  workspaceId,
  conversationId: ExternalId.make("C0GENERAL"),
  rootId: ExternalId.make(`${rootId}.0`),
});

const harness = Effect.gen(function* () {
  const queued: { job: ChatJob; delayMs: number }[] = [];
  let reservations = 0;
  let nextAt = 0;
  const jobs = ChatJobs.of({
    enqueue: (job, delay = Duration.zero) =>
      Effect.sync(() => {
        queued.push({ job, delayMs: Duration.toMillis(delay) });
      }),
  });
  const budgets = RateBudgets.of({
    reserve: (_key, interval, maxWait) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) => {
        reservations += 1;
        const step = Duration.toMillis(interval);
        if (nextAt > now + Duration.toMillis(maxWait)) {
          return Effect.fail(
            new RateLimited({
              retryAfter: Duration.millis(Math.max(step, nextAt - now)),
            })
          );
        }
        nextAt = Math.max(nextAt, now) + step;
        return Effect.succeed(Duration.millis(nextAt - step - now));
      }),
    penalize: () => Effect.void,
  });
  const scheduled = yield* scheduleReplies(jobs, budgets, {
    every: THROTTLED_REPLIES_EVERY,
    horizon: REPLIES_HORIZON,
  });
  const importThreads = (from: number, count: number) =>
    Effect.forEach(
      Array.from({ length: count }, (_, index) => replies(from + index)),
      (job) => scheduled.enqueue(job),
      { discard: true }
    );
  return {
    enqueue: scheduled.enqueue,
    importThreads,
    queued: () => queued.length,
    delays: () => queued.map(({ delayMs }) => delayMs),
    rootIds: () =>
      queued.flatMap(({ job }) =>
        job._tag === "ChatFetchReplies" ? [job.rootId] : []
      ),
    reservations: () => reservations,
  };
});

it.effect(
  "a 3,000-thread import queues only what the reply budget can serve, one per slot",
  () =>
    Effect.gen(function* () {
      const { importThreads, queued, delays, reservations } = yield* harness;

      yield* importThreads(0, 3000);

      expect(queued()).toBe(SLOTS);
      expect(delays()).toEqual(
        Array.from({ length: SLOTS }, (_, slot) => slot * EVERY_MS)
      );
      expect(reservations()).toBe(SLOTS + 1);
    })
);

it.effect(
  "re-importing the same threads queues nothing and leaves the budget alone",
  () =>
    Effect.gen(function* () {
      const { importThreads, queued, reservations } = yield* harness;
      yield* importThreads(0, 3000);

      yield* TestClock.adjust("30 seconds");
      yield* importThreads(0, 3000);
      yield* importThreads(5000, 100);

      expect(queued()).toBe(SLOTS);
      expect(reservations()).toBe(SLOTS + 1);
    })
);

it.effect("slots open again as the booked minutes pass", () =>
  Effect.gen(function* () {
    const { importThreads, queued } = yield* harness;
    yield* importThreads(0, 3000);

    yield* TestClock.adjust(Duration.times(THROTTLED_REPLIES_EVERY, 5));
    yield* importThreads(10_000, 100);

    expect(queued()).toBe(SLOTS + 5);
  })
);

it.effect(
  "a thread refused while the budget is booked is queued by the next reconcile once a slot frees",
  () =>
    Effect.gen(function* () {
      const { enqueue, importThreads, queued, rootIds } = yield* harness;
      yield* importThreads(0, 3000);
      const refusedRoot = ExternalId.make("2999.0");

      yield* enqueue(replies(2999));
      expect(rootIds()).not.toContain(refusedRoot);

      yield* TestClock.adjust(THROTTLED_REPLIES_EVERY);
      yield* enqueue(replies(2999));

      expect(queued()).toBe(SLOTS + 1);
      expect(rootIds().at(-1)).toBe(refusedRoot);
    })
);

it.effect(
  "other chat jobs pass straight through while replies are booked",
  () =>
    Effect.gen(function* () {
      const { enqueue, importThreads, queued, reservations } = yield* harness;
      yield* importThreads(0, 3000);
      yield* enqueue({ _tag: "ChatSweep" });
      expect(queued()).toBe(SLOTS + 1);
      expect(reservations()).toBe(SLOTS + 1);
    })
);
