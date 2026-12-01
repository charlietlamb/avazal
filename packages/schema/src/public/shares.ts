import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicSharesApi extends HttpApiGroup.make("shares").middleware(
  AgentAuthentication
) {}
