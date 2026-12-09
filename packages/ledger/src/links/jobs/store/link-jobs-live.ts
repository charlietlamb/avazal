import { Listener } from "@avazal/db-client/listener";
import { Cause, Duration, Effect, Layer, Option } from "effect";
import { holdLease, later, now } from "../../../db/lease-clock";
import { LedgerDatabase } from "../../../db/ledger-database";
import { IntakeLimits } from "../../../intake/intake-limits";
import { storeCall } from "../../../store/store-call";
import { followChannel } from "../../../store/tail-follower";
import { sweepTables } from "../../../sweeper/sweep-job";
import { CurrentLinkModel } from "../../model/link-model-live";
import type { LinkJob } from "../link-job";
import { LinkJobHandler } from "../link-job-handler";
import { LinkJobs } from "../link-jobs";
import {
  claimJobs,
  finishJob,
  noteFailure,
  stillLeased,
  supersedeOlderJobs,
} from "./job-repository";
import { keepCanonical, markDirty } from "./mark-dirty";

const DEBOUNCE = Duration.minutes(2);
const MAX_WALK = 10_000;
const CLAIM_BATCH = 25;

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
      const held = yield* holdLease(lease, maxAttempts);
      yield* storeCall(() => supersedeOlderJobs(db, model.version, held.now));
      const jobs = yield* storeCall(() =>
        claimJobs(db, CLAIM_BATCH, model.version, held)
      );
      const kept = yield* keepCanonical(db, jobs, held.now, MAX_WALK);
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
              Effect.zipRight(
                Effect.logWarning("link job failed", cause),
                storeCall(() =>
                  noteFailure(
                    db,
                    job,
                    held.token,
                    Option.match(Cause.failureOption(cause), {
                      onNone: () => "defect",
                      onSome: (error) => error._tag,
                    })
                  )
                ).pipe(Effect.ignore)
              )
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

    const run = followChannel(
      listener,
      sweepTables.link_jobs.channel,
      runOnce.pipe(
        Effect.repeat({ while: (claimed) => claimed === CLAIM_BATCH })
      ),
      "link job pass failed"
    ).pipe(Effect.withSpan("LinkJobs.run"));

    return LinkJobs.of({ markDirty: dirty, runOnce, run });
  })
);

export const LinkJobsWorkersLive = Layer.scopedDiscard(
  Effect.flatMap(LinkJobs, (jobs) => Effect.forkScoped(jobs.run))
);
