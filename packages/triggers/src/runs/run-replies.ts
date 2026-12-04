import type { AgentRejected } from "@avazal/harnesses/schema/agent-rejected";
import { Context, type Effect, Schema } from "effect";

export const ThreadReply = Schema.Struct({
  messageId: Schema.String,
  asAgent: Schema.Boolean,
});
export type ThreadReply = typeof ThreadReply.Type;

export interface RunRepliesShape {
  readonly ask: (
    runId: string,
    text: string
  ) => Effect.Effect<void, AgentRejected>;
  readonly refresh: (runId: string) => Effect.Effect<void>;
}

export class RunReplies extends Context.Tag("@avazal/triggers/RunReplies")<
  RunReplies,
  RunRepliesShape
>() {}
