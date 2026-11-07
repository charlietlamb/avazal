import {
  plainRichText,
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import { fromRichTextBlocks } from "@avazal/slack/mapping/rich-text/rich-text";
import { Option, Schema } from "effect";
import type { AppDataTable, DataCell } from "@/chat/app-content/app-content";
import { columnAlign } from "@/chat/app-content/data-table-view";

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
        })
      )
    )
  ),
});
type TableBlock = typeof TableBlock.Type;

const decodeCell = Schema.decodeUnknownOption(Cell);

const TABLE_PAGE_SIZE = 10;

const NUMBER_NOISE = /[^\d.-]/g;

const NUMERIC = /^[\s+\-−$€£¥]*\d[\d,.\s]*(?:%|[kKmMbB])?\s*$/;

const cell = (raw: unknown): RichText =>
  Option.match(decodeCell(raw), {
    onNone: () => plainRichText(""),
    onSome: (decoded) =>
      decoded.type === "raw_text"
        ? plainRichText(decoded.text)
        : Option.getOrElse(fromRichTextBlocks([decoded]), () =>
            plainRichText("")
          ),
  });

const dataCell = (text: RichText, numeric: boolean): DataCell => {
  const plain = plainText(text).trim();
  const value = Number(plain.replace(NUMBER_NOISE, ""));
  return {
    control: null,
    sort: numeric && plain !== "" && Number.isFinite(value) ? value : plain,
    text,
  };
};

const isNumeric = (rows: readonly (readonly RichText[])[], index: number) => {
  const values = rows
    .map((row) => plainText(row[index] ?? { blocks: [] }).trim())
    .filter((value) => value !== "");
  return values.length > 0 && values.every((value) => NUMERIC.test(value));
};

export const table = (block: TableBlock): AppDataTable => {
  const [header = [], ...body] = block.rows.map((row) => row.map(cell));
  const width = Math.max(header.length, ...body.map((row) => row.length));
  const numeric = Array.from({ length: width }, (_, index) =>
    isNumeric(body, index)
  );
  const rows = [header, ...body].map((row, at) =>
    numeric.map((isNumber, index) =>
      dataCell(row[index] ?? plainRichText(""), at > 0 && isNumber)
    )
  );
  const fallback = columnAlign(rows, width);
  return {
    align: fallback.map(
      (align, index) => block.column_settings?.[index]?.align ?? align
    ),
    caption: null,
    pageSize: TABLE_PAGE_SIZE,
    rowHeader: null,
    rows,
  };
};
