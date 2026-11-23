import { ExternalId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";

export const SlackTextStyle = Schema.Struct({
  bold: Schema.optional(Schema.Boolean),
  italic: Schema.optional(Schema.Boolean),
  strike: Schema.optional(Schema.Boolean),
  underline: Schema.optional(Schema.Boolean),
  code: Schema.optional(Schema.Boolean),
});
export type SlackTextStyle = typeof SlackTextStyle.Type;

const style = Schema.optional(SlackTextStyle);

export const SlackRichTextInline = Schema.Union(
  Schema.Struct({ type: Schema.Literal("text"), text: Schema.String, style }),
  Schema.Struct({
    type: Schema.Literal("link"),
    url: Schema.String,
    text: Schema.optional(Schema.String),
    style,
  }),
  Schema.Struct({ type: Schema.Literal("canvas"), file_id: ExternalId }),
  Schema.Struct({
    type: Schema.Literal("user"),
    user_id: ExternalId,
  }),
  Schema.Struct({
    type: Schema.Literal("usergroup"),
    usergroup_id: ExternalId,
  }),
  Schema.Struct({
    type: Schema.Literal("channel"),
    channel_id: ExternalId,
  }),
  Schema.Struct({
    type: Schema.Literal("broadcast"),
    range: Schema.Literal("here", "channel", "everyone"),
  }),
  Schema.Struct({
    type: Schema.Literal("emoji"),
    name: Schema.String,
    skin_tone: Schema.optional(Schema.Number),
    display_url: Schema.optional(Schema.String),
  }),
  Schema.Struct({
    type: Schema.Literal("date"),
    timestamp: Schema.Number,
    format: Schema.String,
    fallback: Schema.optional(Schema.String),
  }),
  Schema.Struct({ type: Schema.Literal("color"), value: Schema.String })
);
export type SlackRichTextInline = typeof SlackRichTextInline.Type;

export const SlackUnknownInline = Schema.Struct({
  text: Schema.optional(Schema.String),
  fallback: Schema.optional(Schema.String),
  url: Schema.optional(Schema.String),
});
export type SlackUnknownInline = typeof SlackUnknownInline.Type;

const elements = Schema.Array(Schema.Unknown);

const SlackRichTextSection = Schema.Struct({
  type: Schema.Literal("rich_text_section"),
  elements,
});

export const SlackRichTextElement = Schema.Union(
  SlackRichTextSection,
  Schema.Struct({
    type: Schema.Literal("rich_text_list"),
    style: Schema.Literal("bullet", "ordered"),
    indent: Schema.optional(Schema.Number),
    offset: Schema.optional(Schema.Number),
    elements: Schema.Array(SlackRichTextSection),
  }),
  Schema.Struct({ type: Schema.Literal("rich_text_quote"), elements }),
  Schema.Struct({
    type: Schema.Literal("rich_text_preformatted"),
    elements,
    language: Schema.optional(Schema.String),
  })
);
export type SlackRichTextElement = typeof SlackRichTextElement.Type;

export const SlackRichTextBlock = Schema.Struct({
  type: Schema.Literal("rich_text"),
  block_id: Schema.optional(Schema.String),
  elements: Schema.Array(Schema.Unknown),
});
export type SlackRichTextBlock = typeof SlackRichTextBlock.Type;
