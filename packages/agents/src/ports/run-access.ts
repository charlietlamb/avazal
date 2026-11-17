import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import type { RunSource } from "@avazal/schema/agents/runs/run";
import type { Member } from "@avazal/schema/principal";
import { Context, type Effect, type Option } from "effect";

export interface RunContext {
  readonly hosts: readonly string[];
  readonly note: string;
  readonly secrets: Readonly<Record<string, string>>;
}

export interface RunAccessShape {
  readonly grant: (
    member: Member,
    run: {
      readonly harness: HarnessId;
      readonly id: string;
      readonly source: RunSource;
    }
  ) => Effect.Effect<Option.Option<RunContext>>;
  readonly revoke: (run: {
    readonly id: string;
    readonly requesterUserId: string;
  }) => Effect.Effect<void>;
}

/* Optional: gives an outbound run a short-lived Avazal key for the thread it started from. */
export class RunAccess extends Context.Tag("@avazal/agents/RunAccess")<
  RunAccess,
  RunAccessShape
>() {}
