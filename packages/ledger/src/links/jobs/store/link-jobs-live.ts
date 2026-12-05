import { Listener } from "@avazal/db-client/listener";
import {
  Clock,
  Duration,
  Effect,
  Layer,
  Queue,
  Random,
  Schedule,
} from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import { IntakeLimits } from "../../../intake/intake-limits";
import { storeCall } from "../../../store/store-call";
import { sweepTables } from "../../../sweeper/sweep-job";
import { CurrentLinkModel } from "../../model/link-model-live";
import type { LinkJob } from "../link-job";
import { LinkJobHandler } from "../link-job-handler";
import { LinkJobs } from "../link-jobs";
import { claimJobs, finishJob, stillLeased } from "./job-repository";
import { keepCanonical, markDirty } from "./mark-dirty";

const DEBOUNCE = Duration.minutes(2);
const MAX_WALK = 10_000;
const DRAIN_EVERY = Duration.seconds(30);
const CLAIM_BATCH = 25;

const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

const later = (at: Date, by: Duration.Duration) =>
  new Date(at.getTime() + Duration.toMillis(by));

const token = Effect.map(Random.next, (value) =>
  value.toString(36).slice(2).padEnd(12, "0")
);

export const LinkJobsLive = Layer.effect(
  LinkJobs,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const listener = yield* Listener;
    const handler = yield* LinkJobHandler;
    const { lease, maxAttempts } = yield* IntakeLimits;
    const { model } = yield* CurrentLinkModel;

    const dirty = (orgId: string, subjects: readonly string[]) =>
      Effect.flatMap(now, (at) =>
        markDirty(
          db,
          {
            orgId,
            linkerVersion: model.version,
            subjects,
            dueAt: later(at, DEBOUNCE),
          },
          MAX_WALK
        )
      ).pipe(Effect.withSpan("LinkJobs.markDirty", { attributes: { orgId } }));

    const runOnce = Effect.gen(function* () {
      const at = yield* now;
      const held = {
        now: at,
        until: later(at, lease),
        token: yield* token,
        maxAttempts,
      };
      const jobs = yield* storeCall(() => claimJobs(db, CLAIM_BATCH, held));
      const kept = yield* keepCanonical(db, jobs, at, MAX_WALK);
      const dispatch = (job: LinkJob) =>
        handler
          .handle(job, held.token)
          .pipe(
            Effect.flatMap((settled) =>
              storeCall(() => finishJob(db, job, held.token, settled))
            )
          );
      yield* Effect.forEach(
        kept,
        (job) =>
          storeCall(() => stillLeased(db, job, held.token)).pipe(
            Effect.flatMap((owned) => (owned ? dispatch(job) : Effect.void)),
            Effect.catchAllCause((cause) =>
              Effect.logWarning("link job failed", cause)
            ),
            Effect.annotateLogs({ root: job.root }),
            Effect.withSpan("LinkJobs.handle", {
              attributes: { orgId: job.orgId },
            })
          ),
        { discard: true }
      );
      return jobs.length;
    }).pipe(Effect.withSpan("LinkJobs.runOnce"));

    const drain = runOnce.pipe(
      Effect.repeat({ while: (claimed) => claimed === CLAIM_BATCH }),
      Effect.catchAll((error) =>
        Effect.logWarning("link job pass failed", error)
      )
    );

    const run = Effect.scoped(
      Effect.gen(function* () {
        const wakes = yield* Queue.sliding<void>(1);
        yield* listener.listen({
          channels: [sweepTables.link_jobs.channel],
          onNotification: () => Queue.unsafeOffer(wakes, undefined),
          onReconnect: Queue.offer(wakes, undefined),
        });
        yield* Effect.forkScoped(
          Effect.repeat(
            Queue.offer(wakes, undefined),
            Schedule.spaced(DRAIN_EVERY)
          )
        );
        return yield* Effect.forever(Effect.zipRight(Queue.take(wakes), drain));
      })
    ).pipe(Effect.withSpan("LinkJobs.run"));

    return LinkJobs.of({ markDirty: dirty, runOnce, run });
  })
);

export const LinkJobsWorkersLive = Layer.scopedDiscard(
  Effect.flatMap(LinkJobs, (jobs) => Effect.forkScoped(jobs.run))
);
