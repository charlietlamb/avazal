import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { AgentAuthentication } from "./agent-authentication";
import { PublicId } from "./ids";
import { rpc } from "./rpc";

const Reaction = Schema.Struct({
  target: PublicId.annotations({
    description:
      "The chat message to react to: its id chcv_…@<ts> from messages_list.",
  }),
  emoji: Schema.NonEmptyString.annotations({
    description:
      "The Slack name without colons, such as eyes or white_check_mark; emoji_list has custom ones.",
  }),
});

export class PublicReactionsApi extends HttpApiGroup.make("reactions")
  .add(
    rpc("reactions", "create", {
      scope: { access: "write", concepts: ["messages"] },
      risk: "outward",
      summary: "React to a message",
      description: "Adds your emoji reaction to a chat message.",
    }).setPayload(Reaction)
  )
  .add(
    rpc("reactions", "delete", {
      scope: { access: "write", concepts: ["messages"] },
      risk: "outward",
      summary: "Remove your reaction",
      description: "Removes your emoji reaction from a chat message.",
    }).setPayload(Reaction)
  )
  .middleware(AgentAuthentication) {}
