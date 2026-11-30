import { Schema } from "effect";
import { SlackRichTextBlock } from "./rich-text";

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

export const RadioButtons = Schema.Struct({
  type: Schema.Literal("radio_buttons"),
  action_id: identifier,
  options: Schema.Array(SlackOption).pipe(
    Schema.minItems(1),
    Schema.maxItems(10)
  ),
  initial_option: Schema.optional(SlackOption),
});
export type RadioButtons = typeof RadioButtons.Type;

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

const Accessory = Schema.Union(Button, Overflow, StaticSelect, ImageElement);

export const SectionBlock = Schema.Struct({
  type: Schema.Literal("section"),
  text: Schema.optional(TextObject(3000)),
  fields: Schema.optional(
    Schema.Array(TextObject(2000)).pipe(Schema.maxItems(10))
  ),
  accessory: Schema.optional(Accessory),
  ...BlockId,
});

export const ContextBlock = Schema.Struct({
  type: Schema.Literal("context"),
  elements: Schema.Array(Schema.Union(TextObject(2000), ImageElement)).pipe(
    Schema.maxItems(10)
  ),
  ...BlockId,
});

const ActionElement = Schema.Union(
  Button,
  Overflow,
  StaticSelect,
  RadioButtons
);

export const ActionsBlock = Schema.Struct({
  type: Schema.Literal("actions"),
  elements: Schema.Array(ActionElement).pipe(Schema.maxItems(25)),
  ...BlockId,
});

export const DividerBlock = Schema.Struct({
  type: Schema.Literal("divider"),
  ...BlockId,
});

const RawText = Schema.Struct({
  type: Schema.Literal("raw_text"),
  text: Schema.String,
});

const RawNumber = Schema.Struct({
  type: Schema.Literal("raw_number"),
  value: Schema.Number,
  text: Schema.optional(Schema.String),
});

const ActionCell = Schema.Struct({
  type: Schema.Literal("action_cell"),
  element: Button,
  fallback: Schema.optional(Schema.Union(RawText, RawNumber)),
});

const TableCell = Schema.Union(
  RawText,
  RawNumber,
  SlackRichTextBlock,
  ActionCell
);

const InputElement = Schema.Union(PlainTextInput, StaticSelect, RadioButtons);

export const InputBlock = Schema.Struct({
  type: Schema.Literal("input"),
  label: plainText(2000),
  element: InputElement,
  hint: Schema.optional(plainText(2000)),
  optional: Schema.optional(Schema.Boolean),
  dispatch_action: Schema.optional(Schema.Boolean),
  ...BlockId,
});

const modalBlocks = [
  HeaderBlock,
  SectionBlock,
  ContextBlock,
  ActionsBlock,
  DividerBlock,
  SlackRichTextBlock,
  InputBlock,
] as const;

export const ModalBlock = Schema.Union(...modalBlocks);
export type ModalBlock = typeof ModalBlock.Type;

const tableTextLimit = 20_000;

const richText = (node: unknown): number => {
  if (Array.isArray(node)) {
    return node.reduce((sum: number, child) => sum + richText(child), 0);
  }
  if (typeof node !== "object" || node === null) {
    return 0;
  }
  const own =
    "text" in node && typeof node.text === "string" ? node.text.length : 0;
  return own + ("elements" in node ? richText(node.elements) : 0);
};

const cellText = (cell: typeof TableCell.Type): number => {
  switch (cell.type) {
    case "raw_text":
      return cell.text.length;
    case "raw_number":
      return cell.text?.length ?? 0;
    case "rich_text":
      return richText(cell.elements);
    default:
      return cell.element.text.text.length;
  }
};

const tableText = (rows: readonly (readonly (typeof TableCell.Type)[])[]) =>
  rows.flat().reduce((sum, cell) => sum + cellText(cell), 0);

export const DataTableBlock = Schema.Struct({
  type: Schema.Literal("data_table"),
  caption: Schema.String,
  rows: Schema.Array(
    Schema.Array(TableCell).pipe(Schema.minItems(1), Schema.maxItems(20))
  ).pipe(Schema.minItems(2), Schema.maxItems(201)),
  page_size: Schema.optional(Schema.Int.pipe(Schema.between(1, 100))),
  row_header_column_index: Schema.optional(Schema.Int),
  ...BlockId,
}).pipe(
  Schema.filter(
    ({ rows }) =>
      rows.every((row) => row.length === rows[0]?.length) ||
      "every data_table row has the same number of cells"
  ),
  Schema.filter(
    ({ rows }) =>
      tableText(rows) <= tableTextLimit ||
      `a data_table holds at most ${tableTextLimit} characters of cell text`
  ),
  Schema.filter(
    ({ rows }) =>
      (rows[0] ?? []).every((cell) => cell.type !== "rich_text") ||
      "a data_table header row has no rich_text cells"
  )
);

export const Block = Schema.Union(...modalBlocks, DataTableBlock);
export type Block = typeof Block.Type;

type Interactive =
  | typeof Accessory.Type
  | typeof ActionElement.Type
  | typeof InputElement.Type;

const cellElements = (cell: typeof TableCell.Type): readonly Interactive[] =>
  cell.type === "action_cell" ? [cell.element] : [];

const elementsOf = (block: Block): readonly Interactive[] => {
  switch (block.type) {
    case "actions":
      return block.elements;
    case "section":
      return block.accessory === undefined ? [] : [block.accessory];
    case "input":
      return [block.element];
    case "data_table":
      return block.rows.flat().flatMap(cellElements);
    default:
      return [];
  }
};

const isDistinct = (ids: readonly string[]) => new Set(ids).size === ids.length;

const hasDistinctIds = (blocks: readonly Block[]) =>
  isDistinct(blocks.flatMap((block) => block.block_id ?? [])) &&
  isDistinct(
    blocks
      .flatMap(elementsOf)
      .flatMap((element) => ("action_id" in element ? element.action_id : []))
  );

const blocksUpTo = <B extends Block, I>(
  block: Schema.Schema<B, I>,
  max: number
) =>
  Schema.Array(block).pipe(
    Schema.maxItems(max),
    Schema.filter(
      (blocks) =>
        hasDistinctIds(blocks) ||
        "block_id and action_id are unique within a view"
    )
  );

const messageTableText = (blocks: readonly Block[]) =>
  blocks.reduce(
    (sum, block) =>
      block.type === "data_table" ? sum + tableText(block.rows) : sum,
    0
  );

export const MessageBlocks = blocksUpTo(Block, 50).pipe(
  Schema.filter(
    (blocks) =>
      messageTableText(blocks) <= tableTextLimit ||
      `a message holds at most ${tableTextLimit} characters of table cell text`
  )
);
export type MessageBlocks = typeof MessageBlocks.Type;

export const ViewBlocks = blocksUpTo(Block, 100);
export type ViewBlocks = typeof ViewBlocks.Type;

export const ModalBlocks = blocksUpTo(ModalBlock, 100);
export type ModalBlocks = typeof ModalBlocks.Type;
