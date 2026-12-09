import type { DataColumn } from "@avazal/ui/components/tables/data-table";
import { StaffEmptyCell } from "@/staff/components/staff-empty-cell";
import { EMPTY_VALUE } from "@/staff/staff-metrics";

export const numberColumn = <Row,>(
  id: string,
  header: string,
  value: (row: Row) => string,
  width = 56
): DataColumn<Row> => ({
  id,
  header,
  align: "end",
  width,
  cell: (row) => {
    const text = value(row);
    return text === EMPTY_VALUE ? (
      <StaffEmptyCell />
    ) : (
      <span className="truncate text-ink-body tabular-nums" title={text}>
        {text}
      </span>
    );
  },
});
