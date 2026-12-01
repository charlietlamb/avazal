import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicCommentsApi extends HttpApiGroup.make("comments").middleware(
  AgentAuthentication
) {}
