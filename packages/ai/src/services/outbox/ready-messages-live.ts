import {
  ReadyMessages,
  type ReadyMessagesShape,
} from "@avazal/mail/ports/ready-messages";
import type { MailAccountId, MailMessageId } from "@avazal/schema/mail/events";
import { Clock, Duration, Effect, Layer, Ref } from "effect";
import { CostWindowsConfig, windowStart } from "../../domain/cost-windows";
import type { AiLane, ClassifyJob } from "../../domain/jobs";
import { AiStore } from "../../repositories/ai-store";
import { Classifier } from "../classification/classify";
import { AiQueue, enqueueAiJobs } from "../queue/ai-queue";

const SWEEP_GRACE = Duration.minutes(2);
const SWEEP_LIMIT = 500;
const REQUEUE_AFTER = Duration.hours(1);
const INLINE_CONCURRENCY = 4;

const classifyJob = (
  accountId: MailAccountId,
  messageId: MailMessageId,
  lane: AiLane
): ClassifyJob => ({
  _tag: "Classify",
  accountId,
  messageId,
  ...(lane === "realtime" ? {} : { lane }),
});

export const ReadyMessagesLive = Layer.effect(
  ReadyMessages,
  Effect.gen(function* () {
    const store = yield* AiStore;
    const classifier = yield* Classifier;
    const queue = Layer.succeed(AiQueue, yield* AiQueue);
    const windows = yield* CostWindowsConfig;
    const swept = yield* Ref.make<ReadonlyMap<MailMessageId, number>>(
      new Map()
    );

    const settleWithoutModel = (job: ClassifyJob) =>
      classifier.classify(job, "without_model").pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("inline classify failed, queueing").pipe(
            Effect.annotateLogs({
              messageId: job.messageId,
              error: error._tag,
            }),
            Effect.as("deferred" as const)
          )
        )
      );

    const notify: ReadyMessagesShape["notify"] = (
      accountId,
      messageIds,
      lane
    ) =>
      Effect.gen(function* () {
        const jobs = messageIds.map((messageId) =>
          classifyJob(accountId, messageId, lane)
        );
        const results = yield* Effect.forEach(jobs, settleWithoutModel, {
          concurrency: INLINE_CONCURRENCY,
        });
        const deferred = jobs.filter(
          (_, index) => results[index] === "deferred"
        );
        yield* enqueueAiJobs(deferred);
        yield* Effect.logInfo("ready messages triaged").pipe(
          Effect.annotateLogs({
            ready: jobs.length,
            settled: results.filter(
              (result) => result === "classified" || result === "unchanged"
            ).length,
            queued: deferred.length,
            outsideWindow: results.filter((result) => result === "skipped")
              .length,
          })
        );
      }).pipe(
        Effect.provide(queue),
        Effect.withSpan("ReadyMessages.notify"),
        Effect.annotateLogs({ accountId, lane })
      );

    return ReadyMessages.of({
      notify,
      backfillCompleted: (accountId) =>
        Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          const recent = yield* store.recentInbound(
            accountId,
            windowStart(now, windows.autoDrafts)
          );
          yield* notify(accountId, recent, "backfill");
        }).pipe(
          Effect.withSpan("ReadyMessages.backfillCompleted"),
          Effect.annotateLogs({ accountId })
        ),
      sweep: () =>
        Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          const ready = yield* store.unclassifiedReady({
            since: windowStart(now, windows.model),
            syncedBefore: new Date(now - Duration.toMillis(SWEEP_GRACE)),
            limit: SWEEP_LIMIT,
          });
          const recent = new Map(
            [...(yield* Ref.get(swept))].filter(
              ([, at]) => now - at < Duration.toMillis(REQUEUE_AFTER)
            )
          );
          const due = ready.filter(({ messageId }) => !recent.has(messageId));
          yield* enqueueAiJobs(
            due.map((message) =>
              classifyJob(message.accountId, message.messageId, "backfill")
            )
          );
          yield* Ref.set(
            swept,
            new Map([
              ...recent,
              ...due.map(({ messageId }) => [messageId, now] as const),
            ])
          );
          return due.length;
        }).pipe(Effect.provide(queue), Effect.withSpan("ReadyMessages.sweep")),
    });
  })
);
