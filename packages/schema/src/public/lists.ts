import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicListsApi extends HttpApiGroup.make("lists").middleware(
  AgentAuthentication
) {}
