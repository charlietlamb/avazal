import type { JobQueueError, Outcome } from "@avazal/jobs";
import { Context, type Effect } from "effect";
import type { KeyJob } from "./jobs";

export interface KeyLifecycleShape {
  readonly enqueue: (job: KeyJob) => Effect.Effect<void, JobQueueError>;
  readonly handle: (job: KeyJob) => Effect.Effect<Outcome>;
  readonly rotate: (scope: string) => Effect.Effect<void>;
}

export class KeyLifecycle extends Context.Tag(
  "@avazal/server/keys/KeyLifecycle"
)<KeyLifecycle, KeyLifecycleShape>() {}
