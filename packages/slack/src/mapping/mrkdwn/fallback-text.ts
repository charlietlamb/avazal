import type {
  Inline,
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat/messages/rich-text";

const escapeMrkdwn = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const inlineText = (inline: Inline): string => {
  switch (inline._tag) {
    case "Text":
      return escapeMrkdwn(inline.text);
    case "Link":
      return inline.text === undefined
        ? `<${inline.url}>`
        : `<${inline.url}|${escapeMrkdwn(inline.text)}>`;
    case "Canvas":
      return "Canvas";
    case "MemberMention":
      return `<@${inline.memberId}>`;
    case "ConversationMention":
      return `<#${inline.conversationExternalId}>`;
    case "GroupMention":
      return `<!subteam^${inline.groupId}>`;
    case "Broadcast":
      return `<!${inline.range}>`;
    case "Emoji":
      return `:${inline.name}:`;
    case "Date":
      return escapeMrkdwn(inline.fallback);
    case "Color":
      return escapeMrkdwn(inline.value);
    default:
      return inline satisfies never;
  }
};

const inlinesText = (inlines: readonly Inline[]) =>
  inlines.map(inlineText).join("");

const blockText = (block: RichTextBlock): string => {
  switch (block._tag) {
    case "Section":
      return inlinesText(block.inlines);
    case "List":
      return block.items
        .map(
          (item, index) =>
            `${"    ".repeat(block.indent)}${block.style === "ordered" ? `${index + 1 + (block.offset ?? 0)}.` : "•"} ${inlinesText(item)}`
        )
        .join("\n");
    case "Quote":
      return inlinesText(block.inlines)
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n");
    case "Code":
      return `\`\`\`${inlinesText(block.inlines)}\`\`\``;
    default:
      return block satisfies never;
  }
};

export const fallbackText = (content: RichText): string =>
  content.blocks.map(blockText).join("\n");
