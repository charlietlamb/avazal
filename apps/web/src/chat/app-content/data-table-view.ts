import type { AppDataTable, DataCell, TableAlign } from "./app-content";
export interface TableView {
  readonly column: number;
  readonly descending: boolean;
  readonly page: number;
  readonly query: string;
}
export const columnAlign = (
  rows: readonly (readonly DataCell[])[],
  width: number
): TableAlign[] =>
  Array.from({ length: width }, (_, index) => {
    const sorts = rows
      .slice(1)
      .map((row) => row[index]?.sort ?? "")
      .filter((sort) => sort !== "");
    return sorts.length > 0 && sorts.every((sort) => typeof sort === "number")
      ? "right"
      : "left";
  });

export function dataTableView(table: AppDataTable, view: TableView) {
  const [header = [], ...body] = table.rows;
  const query = view.query.toLocaleLowerCase();
  const rows = body
    .map((cells, index) => ({ cells, index }))
    .filter((row) =>
      row.cells.some((cell) =>
        String(cell.sort).toLocaleLowerCase().includes(query)
      )
    );
  if (view.column >= 0) {
    rows.sort((a, b) => {
      const left = a.cells[view.column]?.sort ?? "";
      const right = b.cells[view.column]?.sort ?? "";
      const result =
        typeof left === "number" && typeof right === "number"
          ? left - right
          : String(left).localeCompare(String(right));
      return view.descending ? -result : result;
    });
  }
  const pages = Math.max(1, Math.ceil(rows.length / table.pageSize));
  const page = Math.min(view.page, pages - 1);
  return {
    header,
    rows: rows.slice(page * table.pageSize, (page + 1) * table.pageSize),
    page,
    pages,
    total: rows.length,
  };
}
