import {
  AmbientJob,
  ambientGroupOf,
  type FireTrigger,
} from "@avazal/ambient/domain/jobs";
import { AmbientQueue } from "@avazal/ambient/ports/ambient-queue";
import { AssistantHome } from "@avazal/ambient/services/assistant/assistant-home";
import { NoticeDelivery } from "@avazal/ambient/services/notices/deliver-notice";
import { TriggerTicker } from "@avazal/ambient/services/trigger-ticker";
import { JobQueue } from "@avazal/jobs";
import { dedupHash } from "@avazal/jobs/dedup-hash";
import { makeEnqueuer } from "@avazal/jobs/enqueuer";
import { Context, Effect, Layer, Match, Schema } from "effect";
import { AssistantCalls } from "./run-assistant-call";
import { ReactionRuns } from "./run-reaction";

const MINUTE_MS = 60_000;

const encodeAmbientJob = Schema.encodeSync(Schema.parseJson(AmbientJob));

const annotations = (job: AmbientJob) => ({
  group: ambientGroupOf(job),
  job: job._tag,
});

export class AmbientJobs extends Context.Tag("@avazal/server/AmbientJobs")<
  AmbientJobs,
  { readonly handle: (job: AmbientJob) => Effect.Effect<void> }
>() {}

const undispatched = (_job: FireTrigger) =>
  Effect.logWarning("trigger fire dropped, no dispatcher");

export const AmbientJobsLive = Layer.effect(
  AmbientJobs,
  Effect.gen(function* () {
    const home = yield* AssistantHome;
    const calls = yield* AssistantCalls;
    const reactions = yield* ReactionRuns;
    const notices = yield* NoticeDelivery;
    const ticker = yield* TriggerTicker;

    return AmbientJobs.of({
      handle: (job) =>
        Match.valueTags(job, {
          RefreshHome: home.refresh,
          RunAssistantCall: calls.run,
          RunReaction: reactions.run,
          DeliverNotice: notices.deliver,
          FireTrigger: undispatched,
          TriggerTick: () => Effect.asVoid(ticker.tick),
        }).pipe(
          Effect.withSpan("AmbientJobs.handle"),
          Effect.annotateLogs(annotations(job))
        ),
    });
  })
);

export const AmbientQueueLive = Layer.effect(
  AmbientQueue,
  Effect.gen(function* () {
    const enqueue = makeEnqueuer(yield* JobQueue, {
      span: "AmbientQueue.enqueue",
      encode: encodeAmbientJob,
      groupOf: ambientGroupOf,
      deduplicationId: (job, nowMillis) =>
        dedupHash(
          `${encodeAmbientJob(job)}${Math.floor(nowMillis / MINUTE_MS)}`
        ),
      annotations,
    });
    return AmbientQueue.of({
      enqueue: (jobs) =>
        Effect.forEach(jobs, enqueue, { discard: true }).pipe(
          Effect.catchAll((error) =>
            Effect.logError("ambient job not enqueued").pipe(
              Effect.annotateLogs({ reason: error.reason })
            )
          )
        ),
    });
  })
);
