import {
  AmbientJob,
  ambientDedupOf,
  ambientGroupOf,
} from "@avazal/ambient/domain/jobs";
import { AmbientQueue } from "@avazal/ambient/ports/ambient-queue";
import { AssistantHome } from "@avazal/ambient/services/assistant/assistant-home";
import { TrackingVerbs } from "@avazal/ambient/services/assistant/tracking-live";
import { TriggerDispatch } from "@avazal/ambient/services/dispatch/trigger-dispatch";
import { TriggerRoutes } from "@avazal/ambient/services/dispatch/trigger-routes";
import { NoticeDelivery } from "@avazal/ambient/services/notices/deliver-notice";
import { TriggerTicker } from "@avazal/ambient/services/trigger-ticker";
import { type Envelope, JobQueue } from "@avazal/jobs";
import { dedupHash } from "@avazal/jobs/dedup-hash";
import { Clock, Context, Effect, Layer, Match, Schema } from "effect";
import { DmDescribe } from "./dm-describe";
import { LinkUnfurls } from "./link-unfurls";
import { AssistantCalls } from "./run-assistant-call";
import { ReactionRuns } from "./run-reaction";

const encodeAmbientJob = Schema.encodeSync(Schema.parseJson(AmbientJob));

const annotations = (job: AmbientJob) => ({
  group: ambientGroupOf(job),
  job: job._tag,
});

export class AmbientJobs extends Context.Tag("@avazal/server/AmbientJobs")<
  AmbientJobs,
  { readonly handle: (job: AmbientJob) => Effect.Effect<void> }
>() {}

export const AmbientJobsLive = Layer.effect(
  AmbientJobs,
  Effect.gen(function* () {
    const home = yield* AssistantHome;
    const calls = yield* AssistantCalls;
    const reactions = yield* ReactionRuns;
    const notices = yield* NoticeDelivery;
    const dispatch = yield* TriggerDispatch;
    const ticker = yield* TriggerTicker;
    const tracking = yield* TrackingVerbs;
    const dmDescribe = yield* DmDescribe;
    const routes = yield* TriggerRoutes;
    const unfurls = yield* LinkUnfurls;

    return AmbientJobs.of({
      handle: (job) =>
        Match.valueTags(job, {
          RefreshHome: home.refresh,
          RunAssistantCall: calls.run,
          RunReaction: reactions.run,
          DeliverNotice: notices.deliver,
          FireTrigger: ({ triggerId, fired, nativeRevision }) =>
            nativeRevision === undefined
              ? dispatch.fire(triggerId, fired)
              : dispatch.fire(triggerId, fired, nativeRevision),
          TriggerTick: () => Effect.asVoid(ticker.tick),
          TrackRun: tracking.settled,
          DescribeInDm: dmDescribe.run,
          RouteRun: routes.route,
          UnfurlLinks: unfurls.unfurl,
        }).pipe(
          Effect.withSpan("AmbientJobs.handle"),
          Effect.annotateLogs(annotations(job))
        ),
    });
  })
);

const envelopeOf =
  (now: number) =>
  (job: AmbientJob): Envelope => {
    const { id, delaySeconds } = ambientDedupOf(job, now, dedupHash);
    return {
      groupId: ambientGroupOf(job),
      deduplicationId: id,
      body: encodeAmbientJob(job),
      ...(delaySeconds === undefined ? {} : { delaySeconds }),
    };
  };

export const AmbientQueueLive = Layer.effect(
  AmbientQueue,
  Effect.map(JobQueue, (queue) =>
    AmbientQueue.of({
      enqueue: (jobs) =>
        Effect.flatMap(Clock.currentTimeMillis, (now) =>
          queue.sendBatch(jobs.map(envelopeOf(now)))
        ).pipe(
          Effect.tapError((error) =>
            Effect.logError("ambient jobs not enqueued").pipe(
              Effect.annotateLogs({ reason: error.reason, jobs: jobs.length })
            )
          ),
          Effect.withSpan("AmbientQueue.enqueue")
        ),
    })
  )
);
