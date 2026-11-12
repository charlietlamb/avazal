import { Layer } from "effect";
import { AgentIdentitiesLive } from "../repositories/agent-identities";
import { AgentCredentialsLive } from "./agent-credentials";
import { IdentityRefinementLive } from "./identity-refinement";

export const AgentAccessLive = Layer.merge(
  AgentCredentialsLive,
  IdentityRefinementLive
).pipe(Layer.provideMerge(AgentIdentitiesLive));
