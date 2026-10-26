import type { RichText } from "@avazal/schema/chat-rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon } from "@phosphor-icons/react";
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
    "px-3 align-middle",
    ALIGN[column?.align ?? "left"],
    index === 0 && "w-full pl-3.5",
    last && "pr-3.5",
    column?.wrapped === true
      ? "min-w-36 whitespace-normal py-2"
      : "whitespace-nowrap"
  );

const TONE = {
  header: "font-medium text-ink-subtle text-xs leading-4",
  first: "font-medium text-ink text-label",
  body: "text-ink-body text-label",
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
    TONE[tone],
    tone !== "header" && column?.numeric === true && "tabular-nums"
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
      className="w-150 max-w-full overflow-x-auto rounded-md bg-raised ring-1 ring-border-subtle ring-inset"
      data-block-table=""
    >
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="h-8 border-border-subtle border-b bg-alpha-4">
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
              className={cn(
                "h-9.5 transition-colors hover:bg-alpha-4",
                at > 0 && "border-border-subtle border-t"
              )}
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
        <div className="flex h-8.5 items-center justify-between border-border-subtle border-t pr-3.5 pl-2">
          <button
            aria-expanded={expanded}
            className="flex h-6 items-center gap-1 rounded-sm px-1.5 font-medium text-ink-muted text-xs outline-none transition-colors hover:bg-alpha-4 hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30"
            onClick={() => setExpanded(!expanded)}
            type="button"
          >
            {expanded ? "Show less" : `Show ${total - rows.length} more`}
            <CaretDownIcon
              className={cn("size-3", expanded && "rotate-180")}
              weight="bold"
            />
          </button>
          <span className="text-ink-subtle text-xs tabular-nums">
            {total} rows
          </span>
        </div>
      ) : null}
    </div>
  );
}
