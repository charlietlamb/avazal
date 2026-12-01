import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatWorkspaceId } from "../chat/ids";
import { AgentAuthentication } from "./agent-authentication";
import { ItemFields } from "./item";
import { rpcList } from "./rpc";

export const PublicEmoji = Schema.Struct({
  ...ItemFields,
  name: Schema.String.annotations({
    description: "The Slack name without colons, as reactions_create takes it.",
  }),
  aliasFor: Schema.NullOr(Schema.String),
}).annotations({
  identifier: "PublicEmoji",
  description: "A custom emoji in a Slack workspace; url is its image.",
});
export type PublicEmoji = typeof PublicEmoji.Type;

export class PublicEmojiApi extends HttpApiGroup.make("emoji")
  .add(
    rpcList("emoji", "list", {
      scope: "messages:read",
      risk: "read",
      summary: "List a workspace's custom emoji",
      description:
        "The custom emoji a Slack workspace adds to the standard set. account comes from accounts_list.",
      item: PublicEmoji,
      filters: { account: ChatWorkspaceId },
    })
  )
  .middleware(AgentAuthentication) {}
