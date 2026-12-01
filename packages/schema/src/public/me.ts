import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicMeApi extends HttpApiGroup.make("me").middleware(
  AgentAuthentication
) {}
