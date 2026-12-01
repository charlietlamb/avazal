import { HttpApiGroup } from "@effect/platform";
import { AgentAuthentication } from "./agent-authentication";

export class PublicEmojiApi extends HttpApiGroup.make("emoji").middleware(
  AgentAuthentication
) {}
