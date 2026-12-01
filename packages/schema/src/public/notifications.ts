import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicNotificationsApi extends HttpApiGroup.make(
  "notifications"
).middleware(AgentAuthentication) {}
