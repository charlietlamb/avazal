import type {
  AgentConnectionId,
  AgentRunId,
} from "@avazal/schema/agents/runs/ids";
import type { Member } from "@avazal/schema/principal";
import { Context, type Effect } from "effect";

export class RunTodoContext extends Context.Tag(
  "@avazal/agents/RunTodoContext"
)<
  RunTodoContext,
  {
    readonly prepare: (
      member: Member,
      runId: AgentRunId,
      connectionId: AgentConnectionId,
      targetId: string,
      captainId: string,
      prompt: string
    ) => Effect.Effect<string>;
    readonly delivered: (
      organizationId: string,
      runId: AgentRunId
    ) => Effect.Effect<void>;
  }
>() {}
