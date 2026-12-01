import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicAccountsApi extends HttpApiGroup.make("accounts").middleware(
  AgentAuthentication
) {}
