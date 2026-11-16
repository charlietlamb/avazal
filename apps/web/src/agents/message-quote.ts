import type {
  Attachment,
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import {
  type Inline,
  plainText,
  type RichText,
  type RichTextBlock,
} from "@avazal/schema/chat/messages/rich-text";

const linked = (inline: Inline): Inline =>
  inline._tag === "Link" && inline.text && inline.text !== inline.url
    ? { _tag: "Text", text: `[${inline.text}](${inline.url})` }
    : inline;

const linkedBlock = (block: RichTextBlock): RichTextBlock =>
  block._tag === "List"
    ? { ...block, items: block.items.map((item) => item.map(linked)) }
    : { _tag: "Section", inlines: block.inlines.map(linked) };

const withLinks = (content: RichText) =>
  plainText({ blocks: content.blocks.map(linkedBlock) });

const titled = (title: string | null, url: string | null) => {
  if (url === null) {
    return title;
  }
  return title === null ? url : `[${title}](${url})`;
};

const attachmentLine = (attachment: Attachment): string | null => {
  switch (attachment._tag) {
    case "Unfurl":
      return [
        titled(attachment.title, attachment.url),
        attachment.text,
        attachment.imageUrl === null ? null : `Image: ${attachment.imageUrl}`,
      ]
        .filter((part) => part !== null && part !== "")
        .join("\n");
    case "Card":
      return [
        titled(attachment.title, attachment.titleUrl),
        attachment.text === null ? null : withLinks(attachment.text),
        attachment.imageUrl === null ? null : `Image: ${attachment.imageUrl}`,
      ]
        .filter((part) => part !== null && part !== "")
        .join("\n");
    case "MessageShare":
      return attachment.preview?.text ?? null;
    case "TaskPreview":
    case "WorkObject":
      return attachment.url;
    default:
      return null;
  }
};

const fileLine = (file: ChatFile) =>
  `${file.mimeType?.startsWith("image/") ? "Image" : "File"}: ${file.title ?? file.name}`;

export const messageQuote = (message: ChatMessage) =>
  [
    withLinks(message.content),
    ...message.attachments.map(attachmentLine),
    ...message.files.filter((file) => file.deletedAt === null).map(fileLine),
  ]
    .filter((part) => part !== null && part.trim() !== "")
    .join("\n\n");

export const withoutImages = (message: ChatMessage): ChatMessage => ({
  ...message,
  files: message.files.filter((file) => !file.mimeType?.startsWith("image/")),
});

export const threadQuote = (
  messages: readonly ChatMessage[],
  nameOf: (message: ChatMessage) => string
) => {
  const live = messages.filter((message) => message.deletedAt === null);
  if (live.length <= 1) {
    return live[0] === undefined ? "" : messageQuote(live[0]);
  }
  return live
    .map((message) => ({ message, quote: messageQuote(message) }))
    .filter(({ quote }) => quote.trim() !== "")
    .map(({ message, quote }) => `${nameOf(message)}:\n${quote}`)
    .join("\n\n");
};
