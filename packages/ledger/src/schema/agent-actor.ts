import { Schema } from "effect";

const AGENT_KINDS: ReadonlySet<string> = new Set(["agent", "bot", "app"]);

export const isAgentActor = (actor: string | undefined) =>
  AGENT_KINDS.has(actor?.split(":")[1] ?? "");

const agentWritten = Schema.is(
  Schema.Struct({
    provenance: Schema.Struct({ text: Schema.Literal("agent") }),
  })
);

export const isAgentEvent = (event: {
  readonly actor?: string;
  readonly data: unknown;
}) => isAgentActor(event.actor) || agentWritten(event.data);
