import type {
  Inline,
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat/messages/rich-text";
import { Option, Schema } from "effect";
import {
  SlackRichTextBlock,
  SlackRichTextElement,
} from "../../schemas/messages/rich-text";
import {
  codeInline,
  inlines,
  listIndent,
  listOffset,
  text,
} from "./rich-text-inline";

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
      const offset = listOffset(value.offset ?? 0);
      return [
        {
          _tag: "List",
          style: value.style,
          indent: listIndent(value.indent ?? 0),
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

const endsInNewline = (inlines: readonly Inline[]) => {
  const last = inlines.at(-1);
  return last?._tag === "Text" && last.text.endsWith("\n");
};

const isSection = (raw: unknown) =>
  decodeElement(raw).pipe(
    Option.exists((value) => value.type === "rich_text_section")
  );

/* Slack stacks adjacent sections as plain lines; separate Section blocks would render with block spacing. */
const elements = (raw: readonly unknown[]): readonly RichTextBlock[] =>
  raw.reduce<RichTextBlock[]>((blocks, item, index) => {
    const previous = blocks.at(-1);
    const next = element(item);
    const [section] = next;
    if (
      previous?._tag === "Section" &&
      section?._tag === "Section" &&
      isSection(raw[index - 1]) &&
      isSection(item)
    ) {
      blocks[blocks.length - 1] = {
        _tag: "Section",
        inlines: [
          ...previous.inlines,
          ...(endsInNewline(previous.inlines) ? [] : [text("\n")]),
          ...section.inlines,
        ],
      };
    } else {
      blocks.push(...next);
    }
    return blocks;
  }, []);

const EDGE_NEWLINES = { start: /^\n+/, end: /\n+$/ } as const;

const trimEdge = (
  items: readonly Inline[],
  edge: keyof typeof EDGE_NEWLINES
): readonly Inline[] => {
  const item = edge === "start" ? items.at(0) : items.at(-1);
  if (item?._tag !== "Text") {
    return items;
  }
  const trimmed = item.text.replace(EDGE_NEWLINES[edge], "");
  if (trimmed === item.text) {
    return items;
  }
  const rest = edge === "start" ? items.slice(1) : items.slice(0, -1);
  if (trimmed === "") {
    return trimEdge(rest, edge);
  }
  const kept = { ...item, text: trimmed };
  return edge === "start" ? [kept, ...rest] : [...rest, kept];
};

const trimSections = (
  blocks: readonly RichTextBlock[]
): readonly RichTextBlock[] =>
  blocks.flatMap((block): readonly RichTextBlock[] => {
    if (block._tag !== "Section") {
      return [block];
    }
    const inlines = trimEdge(trimEdge(block.inlines, "start"), "end");
    return inlines.length === 0 ? [] : [{ ...block, inlines }];
  });

export const fromRichTextBlocks = (
  blocks: readonly unknown[]
): Option.Option<RichText> =>
  Option.all(blocks.map((block) => decodeBlock(block))).pipe(
    Option.filter((decoded) => decoded.length > 0),
    Option.map((decoded) => ({
      blocks: trimSections(
        elements(decoded.flatMap((block) => block.elements))
      ),
    }))
  );
