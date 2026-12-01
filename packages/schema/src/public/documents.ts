import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicDocumentsApi extends HttpApiGroup.make(
  "documents"
).middleware(AgentAuthentication) {}
