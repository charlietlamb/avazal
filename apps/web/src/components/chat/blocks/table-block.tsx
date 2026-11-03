import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import type { TableAlign, TableColumn } from "@/chat/app-content/app-content";
import type { BlockProps } from "@/components/chat/blocks/block-props";
import { TableCell } from "@/components/chat/blocks/table-cell";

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
    index === 0 && "w-full pl-3.5",
    last && "pr-3.5",
    column?.wrapped === true
      ? "min-w-36 whitespace-normal py-2"
      : "whitespace-nowrap"
  );

export function TableBlock({ block: { table } }: BlockProps<"table">) {
  const [expanded, setExpanded] = useState(false);
  const total = table.rows.length;
  const capped = total > TABLE_ROWS_SHOWN;
  const rows = expanded ? table.rows : table.rows.slice(0, TABLE_ROWS_SHOWN);
  const width = table.columns.length;
  return (
    <div
      className="w-160 max-w-full overflow-x-auto rounded-lg ring-1 ring-border-subtle ring-inset"
      data-block-table=""
    >
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="h-8 bg-alpha-4">
            {table.columns.map((column, index) => (
              <th
                className={cn(
                  cellClass(column, index, index === width - 1),
                  "whitespace-nowrap"
                )}
                key={`head:${index}`}
                scope="col"
              >
                <TableCell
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
                "h-9 border-border-subtle border-b transition-colors hover:bg-alpha-4"
              )}
              key={`row:${at}`}
            >
              {table.columns.map((column, index) => (
                <td
                  className={cellClass(column, index, index === width - 1)}
                  key={`cell:${index}`}
                >
                  <TableCell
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
        <div className="flex h-8.5 items-center px-3.5">
          <button
            aria-expanded={expanded}
            className={cn(
              "grow rounded-xs text-left font-medium text-ink-muted text-xs outline-none transition-colors hover:text-ink",
              FOCUS_RING
            )}
            onClick={() => setExpanded(!expanded)}
            type="button"
          >
            {expanded ? "Show less" : `Show ${total - rows.length} more`}
          </button>
          <span className="text-ink-muted text-xs tabular-nums">
            {total} rows
          </span>
        </div>
      ) : null}
    </div>
  );
}
