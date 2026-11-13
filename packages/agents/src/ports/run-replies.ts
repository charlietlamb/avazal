import { Context, type Effect, Schema } from "effect";

export const ThreadReply = Schema.Struct({
  messageId: Schema.String,
  asAgent: Schema.Boolean,
});
export type ThreadReply = typeof ThreadReply.Type;

export interface RunRepliesShape {
  readonly refresh: (runId: string) => Effect.Effect<void>;
}

export class RunReplies extends Context.Tag("@avazal/agents/RunReplies")<
  RunReplies,
  RunRepliesShape
>() {}
