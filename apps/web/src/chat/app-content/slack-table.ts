import { plainText, type RichText } from "@avazal/schema/chat-rich-text";
import { fromRichTextBlocks } from "@avazal/slack/rich-text";
import { Option, Schema } from "effect";
import type {
  AppTable,
  TableAlign,
  TableColumn,
} from "@/chat/app-content/app-content";
import { plainRich } from "@/chat/app-content/slack-text";

const Cell = Schema.Union(
  Schema.Struct({ type: Schema.Literal("raw_text"), text: Schema.String }),
  Schema.Struct({
    type: Schema.Literal("rich_text"),
    elements: Schema.Array(Schema.Unknown),
  })
);

export const TableBlock = Schema.Struct({
  type: Schema.Literal("table"),
  rows: Schema.Array(Schema.Array(Schema.Unknown)),
  column_settings: Schema.optional(
    Schema.Array(
      Schema.NullOr(
        Schema.Struct({
          align: Schema.optional(Schema.Literal("left", "center", "right")),
          is_wrapped: Schema.optional(Schema.Boolean),
        })
      )
    )
  ),
});
type TableBlock = typeof TableBlock.Type;

const decodeCell = Schema.decodeUnknownOption(Cell);

const NUMERIC = /^[\s+\-−$€£¥]*\d[\d,.\s]*(?:%|[kKmMbB])?\s*$/;

const cell = (raw: unknown): RichText =>
  Option.match(decodeCell(raw), {
    onNone: () => plainRich(""),
    onSome: (decoded) =>
      decoded.type === "raw_text"
        ? plainRich(decoded.text)
        : Option.getOrElse(fromRichTextBlocks([decoded]), () => plainRich("")),
  });

const isNumeric = (rows: readonly (readonly RichText[])[], index: number) => {
  const values = rows
    .map((row) => plainText(row[index] ?? { blocks: [] }).trim())
    .filter((value) => value !== "");
  return values.length > 0 && values.every((value) => NUMERIC.test(value));
};

export const table = (block: TableBlock): AppTable => {
  const [header = [], ...body] = block.rows.map((row) => row.map(cell));
  const width = Math.max(header.length, ...body.map((row) => row.length));
  const columns = Array.from({ length: width }, (_, index): TableColumn => {
    const setting = block.column_settings?.[index] ?? null;
    const numeric = isNumeric(body, index);
    const fallback: TableAlign = numeric ? "right" : "left";
    return {
      align: setting?.align ?? fallback,
      numeric,
      wrapped: setting?.is_wrapped === true,
    };
  });
  return { columns, header, rows: body };
};
