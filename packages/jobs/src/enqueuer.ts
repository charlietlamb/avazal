import { Clock, Effect } from "effect";
import type { JobQueueShape } from "./job-queue";

export interface EnqueuerOptions<Job> {
  readonly annotations: (job: Job) => Record<string, unknown>;
  readonly deduplicationId: (job: Job, nowMillis: number) => string;
  readonly encode: (job: Job) => string;
  readonly groupOf: (job: Job) => string;
  readonly span: string;
}

export const makeEnqueuer =
  <Job>(queue: JobQueueShape, options: EnqueuerOptions<Job>) =>
  (job: Job) =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      yield* queue.send({
        groupId: options.groupOf(job),
        deduplicationId: options.deduplicationId(job, now),
        body: options.encode(job),
      });
    }).pipe(
      Effect.withSpan(options.span),
      Effect.annotateLogs(options.annotations(job))
    );
