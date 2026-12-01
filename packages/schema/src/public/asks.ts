import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicAsksApi extends HttpApiGroup.make("asks").middleware(
  AgentAuthentication
) {}
