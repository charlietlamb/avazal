import { Schema } from "effect";
import { isBotActor } from "../identity/person-actor";
import { statedName } from "./stated-name";

const AGENT_KINDS: ReadonlySet<string> = new Set(["agent", "bot", "app"]);

export const isAgentActor = (actor: string | undefined, name?: string) =>
  actor !== undefined &&
  (AGENT_KINDS.has(actor.split(":")[1] ?? "") || isBotActor(actor, name));

const agentWritten = Schema.is(
  Schema.Struct({
    provenance: Schema.Struct({ text: Schema.Literal("agent") }),
  })
);

export const isAgentEvent = (event: {
  readonly actor?: string;
  readonly data: unknown;
}) =>
  isAgentActor(event.actor, statedName(event.data)) || agentWritten(event.data);
