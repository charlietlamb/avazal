import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicMessagesApi extends HttpApiGroup.make("messages").middleware(
  AgentAuthentication
) {}
