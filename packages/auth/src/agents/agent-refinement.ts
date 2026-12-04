import type { Agent, Member } from "@avazal/schema/principal";
import { Context, type Effect, type Option } from "effect";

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
