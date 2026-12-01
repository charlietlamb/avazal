import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicReactionsApi extends HttpApiGroup.make(
  "reactions"
).middleware(AgentAuthentication) {}
