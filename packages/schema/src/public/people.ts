import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicPeopleApi extends HttpApiGroup.make("people").middleware(
  AgentAuthentication
) {}
