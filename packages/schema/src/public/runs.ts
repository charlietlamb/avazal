import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicRunsApi extends HttpApiGroup.make("runs").middleware(
  AgentAuthentication
) {}
