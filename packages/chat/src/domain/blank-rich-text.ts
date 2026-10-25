import type {
  Inline,
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat-rich-text";

const blankInline = (inline: Inline) =>
  inline._tag === "Text" && inline.text.trim() === "";

const blockInlines = (block: RichTextBlock): readonly Inline[] =>
  block._tag === "List" ? block.items.flat() : block.inlines;

export const isBlankRichText = (content: RichText) =>
  content.blocks.every((block) => blockInlines(block).every(blankInline));
