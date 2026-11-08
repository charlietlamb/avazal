import { Button } from "@avazal/ui/components/buttons/button";
import type { AppDataTable } from "@/chat/app-content/app-content";
import { DataTableCell } from "@/components/chat/blocks/data-table/data-table-cell";
import type { DataTableState } from "@/components/chat/blocks/data-table/use-data-table";

export function DataTableHead({
  id,
  state: { descending, interactive, result, sort, sortBy },
  table,
}: {
  readonly id: string;
  readonly state: DataTableState;
  readonly table: AppDataTable;
}) {
  const direction = descending ? "descending" : "ascending";
  return (
    <thead>
      <tr>
        {result.header.map((cell, column) => (
          <th
            aria-sort={column === sort ? direction : undefined}
            data-align={table.align[column]}
            key={`head:${column}`}
            scope="col"
          >
            {interactive ? (
              <Button
                className="-mx-2 -my-1 font-semibold"
                onClick={() => sortBy(column)}
                size="compact-sm"
                variant="ghost"
              >
                {String(cell.sort)}
                {column === sort && (descending ? " ↓" : " ↑")}
              </Button>
            ) : (
              <DataTableCell cell={cell} id={`${id}:head:${column}`} />
            )}
          </th>
        ))}
      </tr>
    </thead>
  );
}
