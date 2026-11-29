import { Schema } from "effect";

const text = (max: number) =>
  Schema.String.pipe(Schema.minLength(1), Schema.maxLength(max));

const identifier = Schema.String.pipe(Schema.maxLength(255));

export const plainText = (max: number) =>
  Schema.Struct({
    type: Schema.Literal("plain_text"),
    text: text(max),
    emoji: Schema.optional(Schema.Boolean),
  });

export const mrkdwn = (max: number) =>
  Schema.Struct({
    type: Schema.Literal("mrkdwn"),
    text: text(max),
  });

const TextObject = (max: number) => Schema.Union(plainText(max), mrkdwn(max));

export const SlackOption = Schema.Struct({
  text: plainText(75),
  value: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(150)),
  description: Schema.optional(plainText(75)),
});
export type SlackOption = typeof SlackOption.Type;

export const Button = Schema.Struct({
  type: Schema.Literal("button"),
  text: plainText(75),
  action_id: identifier,
  value: Schema.optional(Schema.String.pipe(Schema.maxLength(2000))),
  url: Schema.optional(Schema.String.pipe(Schema.maxLength(3000))),
  style: Schema.optional(Schema.Literal("primary", "danger")),
});
export type Button = typeof Button.Type;

export const Overflow = Schema.Struct({
  type: Schema.Literal("overflow"),
  action_id: identifier,
  options: Schema.Array(SlackOption).pipe(
    Schema.minItems(2),
    Schema.maxItems(5)
  ),
});
export type Overflow = typeof Overflow.Type;

export const StaticSelect = Schema.Struct({
  type: Schema.Literal("static_select"),
  action_id: identifier,
  placeholder: Schema.optional(plainText(150)),
  options: Schema.Array(SlackOption).pipe(Schema.maxItems(100)),
  initial_option: Schema.optional(SlackOption),
});
export type StaticSelect = typeof StaticSelect.Type;

export const PlainTextInput = Schema.Struct({
  type: Schema.Literal("plain_text_input"),
  action_id: identifier,
  multiline: Schema.optional(Schema.Boolean),
  initial_value: Schema.optional(Schema.String.pipe(Schema.maxLength(3000))),
  placeholder: Schema.optional(plainText(150)),
  max_length: Schema.optional(Schema.Int.pipe(Schema.between(1, 3000))),
});
export type PlainTextInput = typeof PlainTextInput.Type;

const ImageElement = Schema.Struct({
  type: Schema.Literal("image"),
  image_url: Schema.String,
  alt_text: text(2000),
});

const BlockId = { block_id: Schema.optional(identifier) };

export const HeaderBlock = Schema.Struct({
  type: Schema.Literal("header"),
  text: plainText(150),
  ...BlockId,
});

export const SectionBlock = Schema.Struct({
  type: Schema.Literal("section"),
  text: Schema.optional(TextObject(3000)),
  fields: Schema.optional(
    Schema.Array(TextObject(2000)).pipe(Schema.maxItems(10))
  ),
  accessory: Schema.optional(
    Schema.Union(Button, Overflow, StaticSelect, ImageElement)
  ),
  ...BlockId,
});

export const ContextBlock = Schema.Struct({
  type: Schema.Literal("context"),
  elements: Schema.Array(Schema.Union(TextObject(2000), ImageElement)).pipe(
    Schema.maxItems(10)
  ),
  ...BlockId,
});

export const ActionsBlock = Schema.Struct({
  type: Schema.Literal("actions"),
  elements: Schema.Array(Schema.Union(Button, Overflow, StaticSelect)).pipe(
    Schema.maxItems(25)
  ),
  ...BlockId,
});

export const DividerBlock = Schema.Struct({
  type: Schema.Literal("divider"),
  ...BlockId,
});

export const RichTextBlock = Schema.Struct({
  type: Schema.Literal("rich_text"),
  elements: Schema.Array(
    Schema.Record({ key: Schema.String, value: Schema.Unknown })
  ),
  ...BlockId,
});

export const InputBlock = Schema.Struct({
  type: Schema.Literal("input"),
  label: plainText(2000),
  element: Schema.Union(PlainTextInput, StaticSelect),
  hint: Schema.optional(plainText(2000)),
  optional: Schema.optional(Schema.Boolean),
  ...BlockId,
});

export const Block = Schema.Union(
  HeaderBlock,
  SectionBlock,
  ContextBlock,
  ActionsBlock,
  DividerBlock,
  RichTextBlock,
  InputBlock
);
export type Block = typeof Block.Type;

export const MessageBlocks = Schema.Array(Block).pipe(Schema.maxItems(50));
export type MessageBlocks = typeof MessageBlocks.Type;

export const ViewBlocks = Schema.Array(Block).pipe(Schema.maxItems(100));
export type ViewBlocks = typeof ViewBlocks.Type;
