import type { ExternalId } from "@avazal/schema/chat/ids";
import { hasMessageEmoji } from "@avazal/schema/chat/messages/external-emoji";
import { messageContent } from "../../mapping/messages/message-content";
import { readSubtype } from "../../mapping/messages/subtypes";
import type { MessageReactionsGet } from "../../schemas/responses";

export const hasObservedMessageEmoji = (
  { channel, message }: typeof MessageReactionsGet.Type,
  conversationId: ExternalId,
  messageId: ExternalId,
  name: string,
  url: string
) =>
  channel === conversationId &&
  message.ts === messageId &&
  message.subtype !== "message_deleted" &&
  message.subtype !== "tombstone" &&
  hasMessageEmoji(
    {
      content: messageContent(message).content,
      deletedAt: null,
      restricted: readSubtype(message).restricted,
      reactions: message.reactions.map((reaction) => ({
        emoji: reaction.name,
        url: reaction.url,
      })),
    },
    name,
    url
  );
