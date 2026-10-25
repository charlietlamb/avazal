import type { Inline, RichText } from "@avazal/schema/chat-rich-text";
import { mrkdwnToRichText } from "@avazal/slack/mrkdwn";
import { fromRichTextBlocks } from "@avazal/slack/rich-text";
import { Option, Schema } from "effect";
import type {
  AppBlock,
  AppButton,
  AppField,
} from "@/chat/app-content/app-content";
import { shortcodeText } from "@/chat/emoji";

const MAX_BUTTONS = 5;
const FIELD_LABEL = /^\*([^*\n]+)\*\n([\s\S]*)$/;

const TextObject = Schema.Struct({
  type: Schema.Literal("plain_text", "mrkdwn"),
  text: Schema.String,
});
type TextObject = typeof TextObject.Type;

const Button = Schema.Struct({
  type: Schema.Literal("button"),
  text: TextObject,
  style: Schema.optional(Schema.Literal("primary", "danger")),
  url: Schema.optional(Schema.String),
  action_id: Schema.optional(Schema.String),
  value: Schema.optional(Schema.String),
});

const Element = Schema.Struct({ type: Schema.String });

const Block = Schema.Union(
  Schema.Struct({ type: Schema.Literal("header"), text: TextObject }),
  Schema.Struct({ type: Schema.Literal("divider") }),
  Schema.Struct({
    type: Schema.Literal("section"),
    text: Schema.optional(TextObject),
    fields: Schema.optional(Schema.Array(TextObject)),
  }),
  Schema.Struct({
    type: Schema.Literal("context"),
    elements: Schema.Array(Schema.Union(TextObject, Element)),
  }),
  Schema.Struct({
    type: Schema.Literal("actions"),
    block_id: Schema.optional(Schema.String),
    elements: Schema.Array(Schema.Union(Button, Element)),
  }),
  Schema.Struct({
    type: Schema.Literal("rich_text"),
    elements: Schema.Array(Schema.Unknown),
  }),
  Schema.Struct({
    type: Schema.Literal("image"),
    image_url: Schema.String,
    alt_text: Schema.String,
  })
);
type Block = typeof Block.Type;

const decodeBlocks = Schema.decodeUnknownOption(Schema.Array(Schema.Unknown));
const decodeBlock = Schema.decodeUnknownOption(Block);
const decodeType = Schema.decodeUnknownOption(Element);
const decodeButton = Schema.decodeUnknownOption(Button);
const decodeText = Schema.decodeUnknownOption(TextObject);

const mrkdwnInlines = (source: string): readonly Inline[] =>
  mrkdwnToRichText(source).blocks.flatMap((block) =>
    block._tag === "List" ? block.items.flat() : block.inlines
  );

const richText = (object: TextObject): RichText =>
  object.type === "mrkdwn"
    ? mrkdwnToRichText(object.text)
    : {
        blocks: [
          {
            _tag: "Section",
            inlines: [{ _tag: "Text", text: shortcodeText(object.text) }],
          },
        ],
      };

const field = (object: TextObject): AppField => {
  const match = object.type === "mrkdwn" ? FIELD_LABEL.exec(object.text) : null;
  if (match === null) {
    return { label: null, value: richText(object) };
  }
  const [, label = "", value = ""] = match;
  return {
    label,
    value: mrkdwnToRichText(value),
  };
};

const button =
  (blockId: string | null) =>
  (element: unknown): Option.Option<AppButton> =>
    decodeButton(element).pipe(
      Option.map((decoded) => ({
        action:
          decoded.action_id === undefined
            ? null
            : {
                actionId: decoded.action_id,
                blockId,
                value: decoded.value ?? null,
              },
        label: shortcodeText(decoded.text.text),
        tone: decoded.style ?? "default",
        url: decoded.url ?? null,
      }))
    );

const context = (elements: readonly unknown[]): RichText => ({
  blocks: [
    {
      _tag: "Section",
      inlines: elements.flatMap((element) =>
        Option.match(decodeText(element), {
          onNone: () => [],
          onSome: (object) =>
            object.type === "mrkdwn"
              ? mrkdwnInlines(object.text)
              : [{ _tag: "Text" as const, text: shortcodeText(object.text) }],
        })
      ),
    },
  ],
});

const fromBlock = (block: Block): readonly AppBlock[] => {
  switch (block.type) {
    case "header":
      return [{ kind: "heading", text: shortcodeText(block.text.text) }];
    case "divider":
      return [{ kind: "divider" }];
    case "image":
      return [{ kind: "image", url: block.image_url, alt: block.alt_text }];
    case "context":
      return [{ kind: "context", text: context(block.elements) }];
    case "rich_text":
      return Option.match(fromRichTextBlocks([block]), {
        onNone: () => [],
        onSome: (text) => [{ kind: "rich", text }],
      });
    case "actions": {
      const toButton = button(block.block_id ?? null);
      const buttons = block.elements.flatMap((element) =>
        Option.toArray(toButton(element))
      );
      const overflow = block.elements.some(
        (element) => element.type === "overflow"
      );
      const others =
        block.elements.length - buttons.length - (overflow ? 1 : 0);
      return [
        {
          kind: "actions",
          buttons: buttons.slice(0, MAX_BUTTONS),
          hidden: Math.max(0, buttons.length - MAX_BUTTONS) + others,
          overflow,
        },
      ];
    }
    default:
      return [
        ...(block.text
          ? [{ kind: "text" as const, text: richText(block.text) }]
          : []),
        ...(block.fields
          ? [{ kind: "fields" as const, fields: block.fields.map(field) }]
          : []),
      ];
  }
};

const unknownBlock = (raw: unknown): AppBlock => ({
  kind: "unknown",
  label: Option.match(decodeType(raw), {
    onNone: () => "A block",
    onSome: ({ type }) => `A ${type.replaceAll("_", " ")} block`,
  }),
});

export const slackBlocks = (payload: unknown): readonly AppBlock[] =>
  Option.match(decodeBlocks(payload), {
    onNone: () => [],
    onSome: (raw) =>
      raw.flatMap((entry) =>
        Option.match(decodeBlock(entry), {
          onNone: () => [unknownBlock(entry)],
          onSome: fromBlock,
        })
      ),
  });
