import { ReactionEvent } from "../schemas/inner-events";
import { changesOnly, decoded, type EventHandler } from "./event-handler";

const reaction = (tag: "ReactionAdded" | "ReactionRemoved") =>
  decoded(ReactionEvent, (event) =>
    changesOnly([
      {
        _tag: tag,
        conversationId: event.item.channel,
        messageId: event.item.ts,
        emoji: event.reaction,
        memberId: event.user,
      },
    ])
  );

export const REACTION_EVENTS: Readonly<Record<string, EventHandler>> = {
  reaction_added: reaction("ReactionAdded"),
  reaction_removed: reaction("ReactionRemoved"),
};
