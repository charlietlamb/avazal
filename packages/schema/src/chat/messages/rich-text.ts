import { Schema } from "effect";
import {
  type ExternalId,
  SlackChannelId,
  SlackFileId,
  SlackMemberId,
  SlackUsergroupId,
} from "../ids";

export const TextStyle = Schema.Struct({
  bold: Schema.optional(Schema.Boolean),
  italic: Schema.optional(Schema.Boolean),
  strike: Schema.optional(Schema.Boolean),
  underline: Schema.optional(Schema.Boolean),
  code: Schema.optional(Schema.Boolean),
});
export type TextStyle = typeof TextStyle.Type;

export const RichTextText = Schema.TaggedStruct("Text", {
  text: Schema.String,
  style: Schema.optional(TextStyle),
});

export type RichTextText = typeof RichTextText.Type;

export const RichTextLink = Schema.TaggedStruct("Link", {
  url: Schema.String,
  text: Schema.optional(Schema.String),
  style: Schema.optional(TextStyle),
});

export const MemberMention = Schema.TaggedStruct("MemberMention", {
  memberId: SlackMemberId,
});

export const ConversationMention = Schema.TaggedStruct("ConversationMention", {
  conversationExternalId: SlackChannelId,
});

export const GroupMention = Schema.TaggedStruct("GroupMention", {
  groupId: SlackUsergroupId,
});

export const BroadcastRange = Schema.Literal("here", "channel", "everyone");
export type BroadcastRange = typeof BroadcastRange.Type;

export const Broadcast = Schema.TaggedStruct("Broadcast", {
  range: BroadcastRange,
});

export const SkinTone = Schema.Int.pipe(Schema.between(2, 6));

export const RichTextEmoji = Schema.TaggedStruct("Emoji", {
  name: Schema.String,
  skinTone: Schema.optional(SkinTone),
  url: Schema.optional(Schema.String),
});

export const RichTextDate = Schema.TaggedStruct("Date", {
  at: Schema.Date,
  format: Schema.String,
  fallback: Schema.String,
});

export const RichTextColor = Schema.TaggedStruct("Color", {
  value: Schema.String,
});

export const RichTextCanvas = Schema.TaggedStruct("Canvas", {
  fileId: SlackFileId,
});

export const Inline = Schema.Union(
  RichTextText,
  RichTextLink,
  RichTextCanvas,
  MemberMention,
  ConversationMention,
  GroupMention,
  Broadcast,
  RichTextEmoji,
  RichTextDate,
  RichTextColor
).annotations({
  identifier: "RichTextInline",
  description: "A run of text, a link, a mention, an emoji, a date or a color.",
});
export type Inline = typeof Inline.Type;

export const SectionBlock = Schema.TaggedStruct("Section", {
  inlines: Schema.Array(Inline),
});

export const ListStyle = Schema.Literal("bullet", "ordered");

export const ListBlock = Schema.TaggedStruct("List", {
  style: ListStyle,
  indent: Schema.NonNegativeInt,
  offset: Schema.optional(Schema.NonNegativeInt),
  items: Schema.Array(Schema.Array(Inline)),
});

export const QuoteBlock = Schema.TaggedStruct("Quote", {
  inlines: Schema.Array(Inline),
});

export const CodeBlock = Schema.TaggedStruct("Code", {
  inlines: Schema.Array(Schema.Union(RichTextText, RichTextLink)),
  language: Schema.optional(Schema.String),
});

export const RichTextBlock = Schema.Union(
  SectionBlock,
  ListBlock,
  QuoteBlock,
  CodeBlock
).annotations({
  identifier: "RichTextBlock",
  description: "A section, list, quote or code block.",
});
export type RichTextBlock = typeof RichTextBlock.Type;

export const RichText = Schema.Struct({
  blocks: Schema.Array(RichTextBlock),
}).annotations({
  identifier: "RichText",
  description: "Formatted content as a list of blocks.",
});
export type RichText = typeof RichText.Type;

export const EMPTY_RICH_TEXT: RichText = { blocks: [] };

export const textSection = (text: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }],
});

export const plainRichText = (text: string): RichText =>
  text === "" ? EMPTY_RICH_TEXT : textSection(text);

export type MemberNameOf = (memberId: ExternalId) => string | undefined;

export const inlineText = (inline: Inline, nameOf?: MemberNameOf): string => {
  switch (inline._tag) {
    case "MemberMention": {
      const name = nameOf?.(inline.memberId);
      return name === undefined ? "" : `@${name}`;
    }
    case "Text":
      return inline.text;
    case "Link":
      return inline.text ?? inline.url;
    case "Canvas":
      return "Canvas";
    case "Emoji":
      return `:${inline.name}:`;
    case "Date":
      return inline.fallback;
    case "Color":
      return inline.value;
    case "Broadcast":
      return `@${inline.range}`;
    default:
      return "";
  }
};

const inlinesText = (inlines: readonly Inline[], nameOf?: MemberNameOf) =>
  inlines.map((inline) => inlineText(inline, nameOf)).join("");

const blockText = (block: RichTextBlock, nameOf?: MemberNameOf) => {
  switch (block._tag) {
    case "List":
      return block.items.map((item) => inlinesText(item, nameOf)).join("\n");
    default:
      return inlinesText(block.inlines, nameOf);
  }
};

export const plainText = (content: RichText, nameOf?: MemberNameOf) =>
  content.blocks.map((block) => blockText(block, nameOf)).join("\n");

const PREVIEW_LENGTH = 200;
const WHITESPACE = /\s+/g;

export const previewText = (content: RichText): string | null => {
  const text = plainText(content).replace(WHITESPACE, " ").trim();
  return text === "" ? null : text.slice(0, PREVIEW_LENGTH);
};

const inlineMentions = (inline: Inline): readonly string[] => {
  switch (inline._tag) {
    case "MemberMention":
      return [inline.memberId];
    case "GroupMention":
      return [`group:${inline.groupId}`];
    case "Broadcast":
      return [inline.range];
    default:
      return [];
  }
};

export const blockInlines = (block: RichTextBlock): readonly Inline[] =>
  block._tag === "List" ? block.items.flat() : block.inlines;

const blankInline = (inline: Inline) =>
  inline._tag === "Text" && inline.text.trim() === "";

export const isBlankRichText = (content: RichText) =>
  content.blocks.every((block) => blockInlines(block).every(blankInline));

export const mentionTargets = (content: RichText): readonly string[] => [
  ...new Set(
    content.blocks
      .flatMap(blockInlines)
      .flatMap((inline) => inlineMentions(inline))
  ),
];

export const linkUrls = (content: RichText): readonly string[] => [
  ...new Set(
    content.blocks
      .flatMap(blockInlines)
      .flatMap((inline) => (inline._tag === "Link" ? [inline.url] : []))
  ),
];
