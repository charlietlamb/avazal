import type { Agent, Member } from "@avazal/schema/principal";
import { Context, type Effect, type Option } from "effect";

/* Optional hook for agent identities: may narrow an agent's scopes or reject it (None), never widen. */
export class AgentRefinement extends Context.Tag(
  "@avazal/auth/AgentRefinement"
)<
  AgentRefinement,
  {
    readonly refine: (
      member: Member,
      agent: Agent
    ) => Effect.Effect<Option.Option<Agent>>;
  }
>() {}
