import { Button } from "@avazal/ui/components/button";
import { Input } from "@avazal/ui/components/input";
import { cn } from "@avazal/ui/lib/utils";
import { useForm, useStore } from "@tanstack/react-form";
import { useState } from "react";
import { dataTableView } from "@/chat/app-content/data-table-view";
import type { BlockProps } from "./block-props";
import { DataTableCell } from "./data-table-cell";
export function DataTableBlock({
  block: { table },
  id,
}: BlockProps<"data_table">) {
  const [view, setView] = useState({
    column: -1,
    descending: false,
    page: 0,
  });
  const form = useForm({ defaultValues: { query: "" } });
  const query = useStore(form.store, (state) => state.values.query);
  const result = dataTableView(table, { ...view, query });
  const sortDirection = view.descending ? "descending" : "ascending";
  const sortArrow = view.descending ? " ↓" : " ↑";
  return (
    <div
      className="min-w-0 overflow-hidden rounded-lg border border-border-subtle"
      data-rich-table=""
    >
      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <span className="font-medium text-sm">{table.caption}</span>
        <form.Field name="query">
          {(field) => (
            <Input
              aria-label={`Filter ${table.caption}`}
              className="h-7 w-40 text-label"
              onChange={(event) => {
                field.handleChange(event.target.value);
                setView({ ...view, page: 0 });
              }}
              placeholder="Filter rows…"
              value={field.state.value}
            />
          )}
        </form.Field>
      </div>
      <div className="max-w-full overflow-x-auto">
        <table className="w-full border-collapse text-label">
          <caption className="sr-only">{table.caption}</caption>
          <thead>
            <tr className="h-9 border-border-subtle border-y">
              {result.header.map((cell, column) => (
                <th
                  aria-sort={column === view.column ? sortDirection : "none"}
                  className={cn(
                    "px-3 text-left font-normal text-ink-muted text-xs",
                    table.rows
                      .slice(1)
                      .every((row) => typeof row[column]?.sort === "number") &&
                      "text-right"
                  )}
                  key={`head:${column}`}
                  scope="col"
                >
                  <Button
                    onClick={() =>
                      setView({
                        ...view,
                        column,
                        descending: column === view.column && !view.descending,
                        page: 0,
                      })
                    }
                    size="compact-sm"
                    variant="ghost"
                  >
                    {String(cell.sort)}
                    {column === view.column ? sortArrow : ""}
                  </Button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.rows.map(({ cells, index }) => (
              <tr
                className="h-9 border-border-subtle border-b last:border-0 hover:bg-alpha-4"
                key={`row:${index}`}
              >
                {cells.map((cell, column) => {
                  const Cell = column === table.rowHeader ? "th" : "td";
                  return (
                    <Cell
                      className={cn(
                        "max-w-80 px-3 py-2 text-left font-normal [overflow-wrap:anywhere]",
                        typeof cell.sort === "number" &&
                          "text-right tabular-nums"
                      )}
                      key={`cell:${column}`}
                      scope={column === table.rowHeader ? "row" : undefined}
                    >
                      <DataTableCell
                        cell={cell}
                        id={`${id}:${index}:${column}`}
                      />
                    </Cell>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {result.total === 0 ? (
        <p className="p-3 text-ink-muted text-label">No matching rows</p>
      ) : null}
      <div className="flex items-center justify-between gap-2 border-border-subtle border-t px-3 py-2">
        <span
          aria-live="polite"
          className="text-ink-muted text-xs tabular-nums"
        >
          {result.total} rows · {result.page + 1} of {result.pages}
        </span>
        <div className="flex gap-1">
          <Button
            aria-label="Previous page"
            disabled={result.page === 0}
            onClick={() => setView({ ...view, page: result.page - 1 })}
            size="compact-sm"
            variant="ghost"
          >
            Previous
          </Button>
          <Button
            aria-label="Next page"
            disabled={result.page + 1 === result.pages}
            onClick={() => setView({ ...view, page: result.page + 1 })}
            size="compact-sm"
            variant="ghost"
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
