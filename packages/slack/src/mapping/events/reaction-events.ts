import type { ChatFollowUp } from "@avazal/chat/ports/chat-provider-types";
import { STANDARD_GLYPHS } from "@avazal/schema/chat/messages/emoji-text";
import { ReactionEvent } from "../../schemas/events/inner-events";
import { tsToDate } from "../ts";
import { decoded, type EventHandler } from "./event-handler";

const isStandard = (emoji: string) =>
  STANDARD_GLYPHS.has(emoji.split("::")[0] ?? emoji);

/* Slack sends no image for a custom emoji in reaction events; partner-only ones
   resolve only from the message's own reactions, which carry a url.
   reactions.get reads just that message and isn't throttled like
   conversations.replies is for unlisted apps. */
const imageFollowUps = (
  event: typeof ReactionEvent.Type
): readonly ChatFollowUp[] =>
  isStandard(event.reaction)
    ? []
    : [
        {
          _tag: "FetchReactions",
          conversationId: event.item.channel,
          messageId: event.item.ts,
        },
      ];

const reaction = (tag: "ReactionAdded" | "ReactionRemoved") =>
  decoded(ReactionEvent, (event) => ({
    changes: [
      {
        _tag: tag,
        conversationId: event.item.channel,
        messageId: event.item.ts,
        emoji: event.reaction,
        memberId: event.user,
        at: tsToDate(event.event_ts),
      },
    ],
    followUps: tag === "ReactionAdded" ? imageFollowUps(event) : [],
  }));

export const REACTION_EVENTS: Readonly<Record<string, EventHandler>> = {
  reaction_added: reaction("ReactionAdded"),
  reaction_removed: reaction("ReactionRemoved"),
};
