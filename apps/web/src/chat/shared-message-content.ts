import type { Conversation } from "@avazal/schema/chat";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { parseSlackLink } from "@avazal/schema/slack-link";

export const sharedMessageContent = (
  message: Pick<ChatMessage, "content" | "attachments">
) => ({
  blocks: message.content.blocks.filter((block) => {
    if (block._tag !== "Section") {
      return true;
    }
    const meaningful = block.inlines.filter(
      (inline) => inline._tag !== "Text" || inline.text.trim() !== ""
    );
    return !(
      meaningful.length &&
      meaningful.every((inline) => {
        if (
          inline._tag !== "Link" ||
          (inline.text && inline.text !== inline.url)
        ) {
          return false;
        }
        const link = parseSlackLink(inline.url);
        return (
          link !== null &&
          message.attachments.some(
            (attachment) =>
              attachment._tag === "MessageShare" &&
              attachment.preview !== null &&
              attachment.conversationExternalId === link.channel &&
              attachment.messageId === link.message
          )
        );
      })
    );
  }),
});

export const sharedMessageUrl = (
  message: Pick<ChatMessage, "content">,
  attachment: ChatMessage["attachments"][number]
) => {
  if (attachment._tag !== "MessageShare") {
    return;
  }
  for (const block of message.content.blocks) {
    if (block._tag !== "Section") {
      continue;
    }
    for (const inline of block.inlines) {
      if (inline._tag !== "Link") {
        continue;
      }
      const link = parseSlackLink(inline.url);
      if (
        link?.channel === attachment.conversationExternalId &&
        link.message === attachment.messageId
      ) {
        return inline.url;
      }
    }
  }
};

export const sharedFileIds = (
  attachments: readonly ChatMessage["attachments"][number][]
): ReadonlySet<string> =>
  new Set(
    attachments.flatMap((attachment) =>
      attachment._tag === "MessageShare" ? (attachment.fileIds ?? []) : []
    )
  );

export const sharedMessagePlace = (
  conversation: Pick<Conversation, "kind" | "name"> | undefined
) => {
  if (conversation === undefined) {
    return "From a private conversation";
  }
  if (conversation.kind === "channel" || conversation.kind === "private") {
    return conversation.name ? `Posted in #${conversation.name}` : null;
  }
  return "Direct message";
};
