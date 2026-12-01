import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicInboxApi extends HttpApiGroup.make("inbox").middleware(
  AgentAuthentication
) {}
