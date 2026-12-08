import { Context, Effect, Layer, Schema } from "effect";

export const AgentTurnReply = Schema.Struct({
  text: Schema.String,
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
      message: string
    ) => Effect.Effect<AgentTurnReply, AgentTurnFailed>;
  }
>() {}

export const AgentTurnOff = Layer.succeed(AgentTurn, {
  run: () => Effect.fail(new AgentTurnFailed({ reason: "agent_off" })),
});
