import { Layer } from "effect";
import { AgentIdentitiesLive } from "../repositories/agent-identities";
import { AgentCredentialsLive } from "./agent-credentials";
import { IdentityRefinementLive } from "./identity-refinement";
import { OAuthGrantsLive } from "./oauth-grants";

export const AgentAccessLive = Layer.mergeAll(
  AgentCredentialsLive,
  OAuthGrantsLive,
  IdentityRefinementLive
).pipe(Layer.provideMerge(AgentIdentitiesLive));
