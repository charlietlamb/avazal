import type { AgentRejected } from "@avazal/schema/agents/runs/errors";
import { Context, type Effect } from "effect";
import type { RunRow } from "../repositories/run-rows";

export interface RunRepliesShape {
  readonly ask: (
    row: RunRow,
    text: string
  ) => Effect.Effect<void, AgentRejected>;
}

export class RunReplies extends Context.Tag("@avazal/agents/RunReplies")<
  RunReplies,
  RunRepliesShape
>() {}
