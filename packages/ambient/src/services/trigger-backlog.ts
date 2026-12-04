import type { JobQueueError } from "@avazal/jobs";
import { retryingEnqueue } from "@avazal/jobs/retry-enqueue";
import {
  makeTriggerBacklog,
  type TriggerBacklogShape,
} from "@avazal/triggers/backlog/trigger-backlog";
import { Context, Effect, Layer } from "effect";
import { AmbientQueue } from "../ports/ambient-queue";
import {
  type Backlogged,
  TriggerBacklogStore,
} from "../repositories/trigger-backlog";

export class TriggerBacklog extends Context.Tag(
  "@avazal/ambient/TriggerBacklog"
)<TriggerBacklog, TriggerBacklogShape<Backlogged, JobQueueError>>() {}

export const TriggerBacklogLive = Layer.effect(
  TriggerBacklog,
  Effect.gen(function* () {
    const store = yield* TriggerBacklogStore;
    const queue = yield* AmbientQueue;
    return TriggerBacklog.of(
      makeTriggerBacklog(
        {
          enqueue: (jobs: readonly Backlogged[]) =>
            retryingEnqueue(() => queue.enqueue(jobs)),
        },
        store
      )
    );
  })
);
