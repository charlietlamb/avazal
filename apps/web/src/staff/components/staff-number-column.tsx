import type { DataColumn } from "@avazal/ui/components/tables/data-table";

export const numberColumn = <Row,>(
  id: string,
  header: string,
  value: (row: Row) => string,
  width = 96
): DataColumn<Row> => ({
  id,
  header,
  align: "end",
  width,
  cell: (row) => (
    <span className="text-ink-body tabular-nums">{value(row)}</span>
  ),
});
