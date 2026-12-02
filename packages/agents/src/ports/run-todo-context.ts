import type {
  AgentConnectionId,
  AgentRunId,
} from "@avazal/schema/agents/runs/ids";
import type { Member } from "@avazal/schema/principal";
import type { ObjectId } from "@avazal/schema/refs/object-id";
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
      prompt: string,
      startingTodo?: ObjectId
    ) => Effect.Effect<string>;
    readonly settle: (
      organizationId: string,
      runId: AgentRunId,
      outcome: "delivered" | "not-accepted"
    ) => Effect.Effect<void>;
  }
>() {}
