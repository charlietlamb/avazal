import {
  AmbientJob,
  ambientGroupOf,
  type RunAssistantCall,
} from "@avazal/ambient/domain/jobs";
import { JobQueue, type JobQueueError } from "@avazal/jobs";
import { dedupHash } from "@avazal/jobs/dedup-hash";
import { Clock, Context, Effect, Layer, Schema } from "effect";

const encodeJob = Schema.encodeSync(Schema.parseJson(AmbientJob));

export class AssistantCallQueue extends Context.Tag(
  "@avazal/server/AssistantCallQueue"
)<
  AssistantCallQueue,
  {
    readonly enqueue: (
      job: RunAssistantCall
    ) => Effect.Effect<void, JobQueueError>;
  }
>() {}

export const AssistantCallQueueLive = Layer.effect(
  AssistantCallQueue,
  Effect.map(JobQueue, (queue) =>
    AssistantCallQueue.of({
      enqueue: (job) =>
        Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          const body = encodeJob(job);
          yield* queue.send({
            body,
            groupId: ambientGroupOf(job),
            deduplicationId: dedupHash(`${body}:${now}`),
          });
        }).pipe(
          Effect.withSpan("AssistantCallQueue.enqueue"),
          Effect.annotateLogs({ tool: job.action.tool })
        ),
    })
  )
);
