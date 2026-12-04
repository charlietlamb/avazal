import type { HarnessEvent } from "@avazal/harnesses/schema/harness-event";
import { Context, type Duration, type Effect, type Option } from "effect";
import type { WatchedRun } from "./watched-run";

export interface RunAppend {
  readonly event: HarnessEvent;
  readonly key: string | null;
}

export interface WatchedRunsShape {
  readonly append: (
    run: Pick<WatchedRun, "id" | "organizationId">,
    events: readonly RunAppend[],
    cursor?: Option.Option<string>
  ) => Effect.Effect<readonly unknown[]>;
  readonly claim: (
    owner: string,
    limit: number,
    lease: Duration.Duration
  ) => Effect.Effect<readonly WatchedRun[]>;
  readonly nextClaimable: (
    held: readonly string[]
  ) => Effect.Effect<Option.Option<Date>>;
  readonly release: (
    runId: string,
    owner: string,
    watch: boolean
  ) => Effect.Effect<void>;
  readonly renew: (
    runId: string,
    owner: string,
    lease: Duration.Duration
  ) => Effect.Effect<boolean>;
}

export class WatchedRuns extends Context.Tag("@avazal/triggers/WatchedRuns")<
  WatchedRuns,
  WatchedRunsShape
>() {}
