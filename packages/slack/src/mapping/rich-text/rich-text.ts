import type {
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat/messages/rich-text";
import { Option, Schema } from "effect";
import {
  SlackRichTextBlock,
  SlackRichTextElement,
} from "../../schemas/messages/rich-text";
import { codeInline, inlines } from "./rich-text-inline";

const decodeElement = Schema.decodeUnknownOption(SlackRichTextElement);
const decodeBlock = Schema.decodeUnknownOption(SlackRichTextBlock);
const decodeContainer = Schema.decodeUnknownOption(
  Schema.Struct({ elements: Schema.Array(Schema.Unknown) })
);

const knownElement = (
  value: SlackRichTextElement
): readonly RichTextBlock[] => {
  switch (value.type) {
    case "rich_text_section":
      return [{ _tag: "Section", inlines: inlines(value.elements) }];
    case "rich_text_list": {
      const offset = Math.max(0, Math.trunc(value.offset ?? 0));
      return [
        {
          _tag: "List",
          style: value.style,
          indent: Math.max(0, Math.trunc(value.indent ?? 0)),
          ...(offset === 0 ? {} : { offset }),
          items: value.elements.map((item) => inlines(item.elements)),
        },
      ];
    }
    case "rich_text_quote":
      return [{ _tag: "Quote", inlines: inlines(value.elements) }];
    case "rich_text_preformatted":
      return [
        {
          _tag: "Code",
          inlines: inlines(value.elements).flatMap(
            (item) => codeInline(item) ?? []
          ),
          ...(value.language === undefined ? {} : { language: value.language }),
        },
      ];
    default:
      return value satisfies never;
  }
};

const unknownElement = (raw: unknown): readonly RichTextBlock[] =>
  decodeContainer(raw).pipe(
    Option.match({
      onNone: () => [],
      onSome: (container) => [
        { _tag: "Section", inlines: inlines(container.elements) },
      ],
    })
  );

const element = (raw: unknown): readonly RichTextBlock[] =>
  decodeElement(raw).pipe(
    Option.match({ onNone: () => unknownElement(raw), onSome: knownElement })
  );

export const fromRichTextBlocks = (
  blocks: readonly unknown[]
): Option.Option<RichText> =>
  Option.all(blocks.map((block) => decodeBlock(block))).pipe(
    Option.filter((decoded) => decoded.length > 0),
    Option.map((decoded) => ({
      blocks: decoded.flatMap((block) => block.elements.flatMap(element)),
    }))
  );
