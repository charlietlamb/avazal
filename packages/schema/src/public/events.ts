import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicEventsApi extends HttpApiGroup.make("events").middleware(
  AgentAuthentication
) {}
