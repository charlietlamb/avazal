import type { JobQueueError } from "@avazal/jobs";
import { Context, type Effect } from "effect";
import type { AmbientJob } from "../domain/jobs";

export class AmbientQueue extends Context.Tag("@avazal/ambient/AmbientQueue")<
  AmbientQueue,
  {
    readonly enqueue: (
      jobs: readonly AmbientJob[]
    ) => Effect.Effect<void, JobQueueError>;
  }
>() {}
