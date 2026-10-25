import type { RichText } from "@avazal/schema/chat-rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import type {
  AppTable,
  TableAlign,
  TableColumn,
} from "@/chat/app-content/app-content";
import { RichTextView } from "@/components/chat/rich-text";

const TABLE_ROWS_SHOWN = 6;

const ALIGN: Record<TableAlign, string> = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

const cellClass = (
  column: TableColumn | undefined,
  index: number,
  last: boolean
) =>
  cn(
    "px-2.5 align-middle",
    ALIGN[column?.align ?? "left"],
    index === 0 && "w-full border-border border-r",
    index > 0 && !last && "border-border-subtle border-r",
    column?.wrapped === true
      ? "min-w-36 whitespace-normal"
      : "whitespace-nowrap"
  );

const TONE = {
  header: "font-medium text-ink-muted",
  first: "font-medium text-ink",
  body: "text-ink-body",
} as const;

const plainCell = (value: RichText | undefined): string | null => {
  const [first, ...rest] = value?.blocks ?? [];
  if (first === undefined) {
    return "";
  }
  if (first._tag !== "Section" || rest.length > 0) {
    return null;
  }
  return first.inlines.every(
    (inline) => inline._tag === "Text" && inline.style === undefined
  )
    ? first.inlines
        .map((inline) => (inline._tag === "Text" ? inline.text : ""))
        .join("")
    : null;
};

function Cell({
  column,
  tone,
  value,
}: {
  readonly column: TableColumn | undefined;
  readonly tone: keyof typeof TONE;
  readonly value: RichText | undefined;
}) {
  const className = cn(
    "text-xs leading-4",
    TONE[tone],
    tone !== "header" && column?.numeric === true && "font-mono tabular-nums"
  );
  const text = plainCell(value);
  if (text !== null) {
    return <span className={className}>{text}</span>;
  }
  return (
    <RichTextView
      className={cn("gap-0", className)}
      content={value ?? { blocks: [] }}
    />
  );
}

export function BlockTable({ table }: { readonly table: AppTable }) {
  const [expanded, setExpanded] = useState(false);
  const total = table.rows.length;
  const capped = total > TABLE_ROWS_SHOWN;
  const rows = expanded ? table.rows : table.rows.slice(0, TABLE_ROWS_SHOWN);
  const width = table.columns.length;
  return (
    <div
      className="w-140 max-w-full overflow-x-auto rounded-md ring-1 ring-border"
      data-block-table=""
    >
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="h-6.5 border-border border-b bg-alpha-4">
            {table.columns.map((column, index) => (
              <th
                className={cn(
                  cellClass(column, index, index === width - 1),
                  "whitespace-nowrap"
                )}
                key={`head:${index}`}
                scope="col"
              >
                <Cell
                  column={column}
                  tone="header"
                  value={table.header[index]}
                />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, at) => (
            <tr
              className={cn("h-7", at > 0 && "border-border-subtle border-t")}
              key={`row:${at}`}
            >
              {table.columns.map((column, index) => (
                <td
                  className={cellClass(column, index, index === width - 1)}
                  key={`cell:${index}`}
                >
                  <Cell
                    column={column}
                    tone={index === 0 ? "first" : "body"}
                    value={row[index]}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {capped ? (
        <div className="flex h-6.5 items-center justify-between border-border border-t bg-alpha-4 px-2.5">
          <span className="text-2xs text-ink-subtle">
            {expanded
              ? `${total} rows · ${width} columns`
              : `${rows.length} of ${total} rows · ${width} columns`}
          </span>
          <button
            aria-expanded={expanded}
            className="rounded-xs font-medium text-2xs text-ink-muted outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30"
            onClick={() => setExpanded(!expanded)}
            type="button"
          >
            {expanded ? "Collapse" : "Expand"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
