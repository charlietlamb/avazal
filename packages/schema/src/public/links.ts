import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicLinksApi extends HttpApiGroup.make("links").middleware(
  AgentAuthentication
) {}
