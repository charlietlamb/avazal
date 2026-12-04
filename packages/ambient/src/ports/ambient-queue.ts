import type { JobQueueError } from "@avazal/jobs";
import type { BacklogQueueShape } from "@avazal/triggers/backlog/backlog-queue";
import { Context } from "effect";
import type { AmbientJob } from "../domain/jobs";

export class AmbientQueue extends Context.Tag("@avazal/ambient/AmbientQueue")<
  AmbientQueue,
  BacklogQueueShape<AmbientJob, JobQueueError>
>() {}
