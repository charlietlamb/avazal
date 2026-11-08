import { GridTable } from "@avazal/ui/components/tables/grid-table";
import { cn } from "@avazal/ui/lib/utils";
import type { BlockProps } from "@/components/chat/blocks/block-props";
import { DataTableCell } from "@/components/chat/blocks/data-table/data-table-cell";
import { DataTableHead } from "@/components/chat/blocks/data-table/data-table-head";
import { DataTablePager } from "@/components/chat/blocks/data-table/data-table-pager";
import { DataTableToolbar } from "@/components/chat/blocks/data-table/data-table-toolbar";
import { useDataTable } from "@/components/chat/blocks/data-table/use-data-table";

export function DataTableBlock({
  block: { table },
  id,
}: BlockProps<"data_table">) {
  const state = useDataTable(table);
  return (
    <div className="flex w-160 max-w-full flex-col gap-2" data-rich-table="">
      <DataTableToolbar caption={table.caption} state={state} />
      <GridTable caption={table.caption ?? undefined}>
        <DataTableHead id={id} state={state} table={table} />
        <tbody>
          {state.result.rows.map(({ cells, index }) => (
            <tr key={`row:${index}`}>
              {cells.map((cell, column) => {
                const Cell = column === table.rowHeader ? "th" : "td";
                return (
                  <Cell
                    className={cn(
                      "[overflow-wrap:anywhere]",
                      typeof cell.sort === "number" && "tabular-nums"
                    )}
                    data-align={table.align[column]}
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
          {state.result.total === 0 ? (
            <tr>
              <td
                className="text-ink-muted"
                colSpan={state.result.header.length}
              >
                No matching rows
              </td>
            </tr>
          ) : null}
        </tbody>
      </GridTable>
      <DataTablePager state={state} />
    </div>
  );
}
