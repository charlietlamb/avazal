import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicSearchApi extends HttpApiGroup.make("search").middleware(
  AgentAuthentication
) {}
