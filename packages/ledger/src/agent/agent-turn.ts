import { Context, Effect, Layer, Schema } from "effect";
import type { SlackAsker } from "./agent-askers";

export const AgentTurnReply = Schema.Struct({
  text: Schema.String,
  held: Schema.optional(Schema.String),
  postIn: Schema.optional(Schema.Array(Schema.String)),
  inputTokens: Schema.Number,
  outputTokens: Schema.Number,
});
export type AgentTurnReply = typeof AgentTurnReply.Type;

export class AgentTurnFailed extends Schema.TaggedError<AgentTurnFailed>()(
  "AgentTurnFailed",
  { reason: Schema.String }
) {}

export class AgentTurn extends Context.Tag("@avazal/ledger/AgentTurn")<
  AgentTurn,
  {
    readonly run: (
      address: string,
      message: string,
      asker?: SlackAsker
    ) => Effect.Effect<AgentTurnReply, AgentTurnFailed>;
  }
>() {}

export const AgentTurnOff = Layer.succeed(AgentTurn, {
  run: () => Effect.fail(new AgentTurnFailed({ reason: "agent_off" })),
});
