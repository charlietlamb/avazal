import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type {
  Inline,
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat/messages/rich-text";
import { parseSlackLink } from "@avazal/schema/chat/slack/link";
import { sameDayIn } from "@avazal/ui/lib/time/format-date";
import { clock12, dayLabel } from "@avazal/ui/lib/time/time-label";

type Attachments = ChatMessage["attachments"];

const URL_TOKEN = /\s*https:\/\/\S+/g;

const previewed = (attachments: Attachments) => (url: string) => {
  const link = parseSlackLink(url);
  return (
    link !== null &&
    attachments.some(
      (attachment) =>
        attachment._tag === "MessageShare" &&
        attachment.preview !== null &&
        attachment.conversationExternalId === link.channel &&
        attachment.messageId === link.message
    )
  );
};

const withoutPreviewed = (
  inline: Inline,
  shown: (url: string) => boolean
): Inline | null => {
  if (inline._tag === "Text") {
    const text = inline.text.replace(URL_TOKEN, (token) =>
      shown(token.trim()) ? "" : token
    );
    if (text === inline.text) {
      return inline;
    }
    return text === "" ? null : { ...inline, text };
  }
  if (inline._tag !== "Link" || (inline.text && inline.text !== inline.url)) {
    return inline;
  }
  return shown(inline.url) ? null : inline;
};

const trimEdges = (inlines: readonly Inline[]) =>
  inlines.map((inline, index) => {
    if (inline._tag !== "Text") {
      return inline;
    }
    const start = index === 0 ? inline.text.trimStart() : inline.text;
    return {
      ...inline,
      text: index === inlines.length - 1 ? start.trimEnd() : start,
    };
  });

export const sharedMessageContent = (
  message: Pick<ChatMessage, "content" | "attachments">
): RichText => {
  const shown = previewed(message.attachments);
  return {
    blocks: message.content.blocks.flatMap((block): RichTextBlock[] => {
      if (block._tag !== "Section") {
        return [block];
      }
      const next = block.inlines.map((inline) =>
        withoutPreviewed(inline, shown)
      );
      if (next.every((inline, index) => inline === block.inlines[index])) {
        return [block];
      }
      const inlines = trimEdges(
        next.filter((inline) => inline !== null)
      ).filter((inline) => inline._tag !== "Text" || inline.text !== "");
      return inlines.length ? [{ ...block, inlines }] : [];
    }),
  };
};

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

export const sharedMessageTime = (at: Date, now: Date) =>
  sameDayIn(at, now) ? clock12(at) : `${dayLabel(at, now)} at ${clock12(at)}`;

export const sharedMessagePlace = (
  conversation: Pick<Conversation, "kind" | "name"> | undefined,
  inThread = false
) => {
  if (conversation === undefined) {
    return "From a private conversation";
  }
  if (conversation.kind === "channel" || conversation.kind === "private") {
    if (!conversation.name) {
      return null;
    }
    return inThread
      ? `From a thread in #${conversation.name}`
      : `Posted in #${conversation.name}`;
  }
  return "Direct message";
};
