import { ChatProviders } from "@avazal/chat/ports/chat-provider";
import {
  RateBudgets,
  type RateBudgetsShape,
} from "@avazal/chat/repositories/rate-budgets";
import { Clock, Duration, Effect, Layer, Option } from "effect";
import {
  ChatJobs,
  ChatJobsLive,
  type ChatJobsShape,
  REPLIES_DEDUPE_WINDOW,
} from "./chat-jobs";

export const THROTTLED_REPLIES_EVERY = Duration.minutes(1);
export const REPLIES_HORIZON = Duration.minutes(15);
const SCHEDULE_PROVIDER = "avazal";
const SCHEDULE_BUCKET = "scheduled:conversations.replies";

export interface ReplySchedule {
  readonly every: Duration.Duration;
  readonly horizon: Duration.Duration;
}

const forgetBefore = (seen: Map<string, number>, since: number) => {
  for (const [key, at] of seen) {
    if (at <= since) {
      seen.delete(key);
    }
  }
};

export const scheduleReplies = (
  jobs: ChatJobsShape,
  budgets: RateBudgetsShape,
  { every, horizon }: ReplySchedule
) =>
  Effect.sync(() => {
    const dedupeMs = Duration.toMillis(REPLIES_DEDUPE_WINDOW);
    const queuedAt = new Map<string, number>();
    const bookedUntil = new Map<string, number>();
    const book = (
      workspaceId: string,
      now: number,
      retryAfter: Duration.Duration
    ) =>
      Effect.sync(() =>
        bookedUntil.set(
          workspaceId,
          now +
            Math.max(
              Duration.toMillis(every),
              Duration.toMillis(retryAfter) - Duration.toMillis(horizon)
            )
        )
      );
    const markQueued = (key: string, now: number) =>
      Effect.sync(() => {
        forgetBefore(queuedAt, now - dedupeMs);
        queuedAt.set(key, now);
      });
    const refused = Effect.logDebug(
      "thread replies not queued, the reply budget is booked; the next reconcile queues them again"
    );

    return ChatJobs.of({
      enqueue: (job, delay = Duration.zero) =>
        job._tag === "ChatFetchReplies"
          ? Effect.gen(function* () {
              const now = yield* Clock.currentTimeMillis;
              const key = `${job.workspaceId}:${job.conversationId}:${job.rootId}`;
              if (
                (queuedAt.get(key) ?? Number.NEGATIVE_INFINITY) >
                now - dedupeMs
              ) {
                return;
              }
              if ((bookedUntil.get(job.workspaceId) ?? 0) > now) {
                return yield* refused;
              }
              const slot = yield* budgets
                .reserve(
                  {
                    provider: SCHEDULE_PROVIDER,
                    workspaceExternalId: job.workspaceId,
                    bucket: SCHEDULE_BUCKET,
                  },
                  every,
                  horizon
                )
                .pipe(
                  Effect.tapError(({ retryAfter }) =>
                    Effect.zipRight(
                      book(job.workspaceId, now, retryAfter),
                      refused
                    )
                  ),
                  Effect.option
                );
              if (Option.isNone(slot)) {
                return;
              }
              yield* jobs.enqueue(job, Duration.max(slot.value, delay));
              yield* markQueued(key, now);
            })
          : jobs.enqueue(job, delay),
    });
  });

export const ScheduledChatJobsLive = Layer.effect(
  ChatJobs,
  Effect.gen(function* () {
    const jobs = yield* ChatJobs;
    const budgets = yield* RateBudgets;
    const { registered, forProvider } = yield* ChatProviders;
    const throttled = yield* Effect.exists(registered, (provider) =>
      forProvider(provider).pipe(
        Effect.map((found) => found.historyThrottled),
        Effect.orElseSucceed(() => false)
      )
    );
    return throttled
      ? yield* scheduleReplies(jobs, budgets, {
          every: THROTTLED_REPLIES_EVERY,
          horizon: REPLIES_HORIZON,
        })
      : jobs;
  })
).pipe(Layer.provide(ChatJobsLive));
