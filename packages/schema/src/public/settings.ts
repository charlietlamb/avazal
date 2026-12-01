import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicSettingsApi extends HttpApiGroup.make("settings").middleware(
  AgentAuthentication
) {}
