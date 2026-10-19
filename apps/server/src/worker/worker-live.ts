import { JobQueue, Outcome } from "@avazal/jobs";
import { decodeMailJob } from "@avazal/mail/jobs";
import { MailSync } from "@avazal/mail/mail-sync";
import { Config, Effect, Layer, Match } from "effect";
import { GmailPullConfigLive, GmailPullLive } from "./gmail-pull";

export const MailWorkerLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const queue = yield* JobQueue;
    const mailSync = yield* MailSync;

    const run = (body: string) =>
      Effect.gen(function* () {
        const job = yield* decodeMailJob(body);
        yield* Match.valueTags(job, {
          Sync: ({ accountId }) => mailSync.sync(accountId),
          HydrateMessages: ({ accountId, messageIds }) =>
            mailSync.hydrateMessages(accountId, messageIds),
          BackfillPage: ({ accountId, ...page }) =>
            mailSync.backfillPage(accountId, page),
          RenewWatch: ({ accountId }) => mailSync.renewWatch(accountId),
        }).pipe(
          Effect.annotateLogs({ accountId: job.accountId, job: job._tag })
        );
        return Outcome.Done();
      }).pipe(
        Effect.catchTag("RateLimited", ({ retryAfter }) =>
          Effect.succeed(Outcome.Defer(retryAfter))
        )
      );

    yield* Effect.forkScoped(queue.consume((delivery) => run(delivery.body)));
    yield* Effect.logInfo("worker polling");
  })
);

export const WorkerLive = Layer.unwrapEffect(
  Config.boolean("WORKER_ENABLED").pipe(
    Config.withDefault(false),
    Effect.map((enabled) =>
      enabled
        ? Layer.mergeAll(
            MailWorkerLive,
            GmailPullLive.pipe(Layer.provide(GmailPullConfigLive))
          )
        : Layer.empty
    )
  )
);
