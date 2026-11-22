import {
  type Inline,
  inlineText,
  type RichText,
  type RichTextBlock,
  type TextStyle,
} from "@avazal/schema/chat/messages/rich-text";

const styled = (text: string, style: TextStyle | undefined) => {
  if (text === "" || style === undefined) {
    return text;
  }
  const code = style.code ? `\`${text}\`` : text;
  const strike = style.strike ? `~~${code}~~` : code;
  const italic = style.italic ? `_${strike}_` : strike;
  return style.bold ? `**${italic}**` : italic;
};

const inlineMarkdown = (inline: Inline) => {
  switch (inline._tag) {
    case "Text":
      return styled(inline.text, inline.style);
    case "Link":
      return inline.text === undefined || inline.text === inline.url
        ? inline.url
        : `[${inline.text}](${inline.url})`;
    default:
      return inlineText(inline);
  }
};

const inlinesMarkdown = (inlines: readonly Inline[]) =>
  inlines.map(inlineMarkdown).join("");

const blockMarkdown = (block: RichTextBlock) => {
  switch (block._tag) {
    case "List":
      return block.items
        .map(
          (item, index) =>
            `${"  ".repeat(block.indent)}${
              block.style === "ordered"
                ? `${(block.offset ?? 0) + index + 1}.`
                : "-"
            } ${inlinesMarkdown(item)}`
        )
        .join("\n");
    case "Quote":
      return inlinesMarkdown(block.inlines)
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n");
    case "Code":
      return `\`\`\`${block.language ?? ""}\n${block.inlines
        .map((inline) => (inline._tag === "Text" ? inline.text : inline.url))
        .join("")}\n\`\`\``;
    default:
      return inlinesMarkdown(block.inlines);
  }
};

export const richTextMarkdown = (content: RichText) =>
  content.blocks.map(blockMarkdown).join("\n\n").trim();
