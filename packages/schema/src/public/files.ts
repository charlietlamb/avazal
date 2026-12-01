import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicFilesApi extends HttpApiGroup.make("files").middleware(
  AgentAuthentication
) {}
