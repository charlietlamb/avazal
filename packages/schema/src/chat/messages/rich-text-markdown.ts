import {
  type Inline,
  inlineText,
  type MemberNameOf,
  type RichText,
  type RichTextBlock,
  type TextStyle,
} from "./rich-text";

const PADDED = /^(\s*)([\s\S]*?)(\s*)$/;

const styled = (text: string, style: TextStyle | undefined) => {
  const [, lead = "", core = "", trail = ""] = PADDED.exec(text) ?? [];
  if (core === "" || style === undefined) {
    return text;
  }
  const code = style.code ? `\`${core}\`` : core;
  const strike = style.strike ? `~~${code}~~` : code;
  const italic = style.italic ? `_${strike}_` : strike;
  return `${lead}${style.bold ? `**${italic}**` : italic}${trail}`;
};

const inlineMarkdown = (inline: Inline, nameOf?: MemberNameOf) => {
  switch (inline._tag) {
    case "Text":
      return styled(inline.text, inline.style);
    case "Link":
      return inline.text === undefined || inline.text === inline.url
        ? inline.url
        : `[${inline.text}](${inline.url})`;
    default:
      return inlineText(inline, nameOf);
  }
};

const inlinesMarkdown = (inlines: readonly Inline[], nameOf?: MemberNameOf) =>
  inlines.map((inline) => inlineMarkdown(inline, nameOf)).join("");

const blockMarkdown = (block: RichTextBlock, nameOf?: MemberNameOf) => {
  switch (block._tag) {
    case "List":
      return block.items
        .map(
          (item, index) =>
            `${"  ".repeat(block.indent)}${
              block.style === "ordered"
                ? `${(block.offset ?? 0) + index + 1}.`
                : "-"
            } ${inlinesMarkdown(item, nameOf)}`
        )
        .join("\n");
    case "Quote":
      return inlinesMarkdown(block.inlines, nameOf)
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n");
    case "Code":
      return `\`\`\`${block.language ?? ""}\n${block.inlines
        .map((inline) => (inline._tag === "Text" ? inline.text : inline.url))
        .join("")}\n\`\`\``;
    default:
      return inlinesMarkdown(block.inlines, nameOf);
  }
};

export const richTextMarkdown = (content: RichText, nameOf?: MemberNameOf) =>
  content.blocks
    .map((block) => blockMarkdown(block, nameOf))
    .join("\n\n")
    .trim();
