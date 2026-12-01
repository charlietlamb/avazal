import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicArtifactsApi extends HttpApiGroup.make(
  "artifacts"
).middleware(AgentAuthentication) {}
