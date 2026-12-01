import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicTriggersApi extends HttpApiGroup.make("triggers").middleware(
  AgentAuthentication
) {}
