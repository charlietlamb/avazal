import type { AgentRejected } from "@avazal/harnesses/schema/agent-rejected";
import { Context, type Effect, Schema } from "effect";
import type { RunRow } from "../repositories/run-rows";

export const ThreadReply = Schema.Struct({
  messageId: Schema.String,
  asAgent: Schema.Boolean,
});
export type ThreadReply = typeof ThreadReply.Type;

export interface RunRepliesShape {
  readonly ask: (
    row: RunRow,
    text: string
  ) => Effect.Effect<void, AgentRejected>;
  readonly refresh: (runId: string) => Effect.Effect<void>;
}

export class RunReplies extends Context.Tag("@avazal/agents/RunReplies")<
  RunReplies,
  RunRepliesShape
>() {}
