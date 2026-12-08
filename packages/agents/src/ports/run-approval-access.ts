import type { HarnessError } from "@avazal/harnesses/harness-error";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { Member } from "@avazal/schema/principal";
import { Context, type Effect } from "effect";

export class RunApprovalAccess extends Context.Tag(
  "@avazal/agents/RunApprovalAccess"
)<
  RunApprovalAccess,
  {
    readonly provision: (
      member: Member,
      runId: AgentRunId
    ) => Effect.Effect<
      {
        readonly env: Readonly<Record<string, string>>;
        readonly instructions: string;
      },
      HarnessError
    >;
  }
>() {}
