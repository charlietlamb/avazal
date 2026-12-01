import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicConversationsApi extends HttpApiGroup.make(
  "conversations"
).middleware(AgentAuthentication) {}
