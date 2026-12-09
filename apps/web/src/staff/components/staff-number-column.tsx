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
  header: (
    <span className="whitespace-nowrap" style={{ minWidth: width }}>
      {header}
    </span>
  ),
  align: "end",
  cell: (row) => {
    const text = value(row);
    return text === EMPTY_VALUE ? (
      <StaffEmptyCell />
    ) : (
      <span className="whitespace-nowrap text-ink-body tabular-nums">
        {text}
      </span>
    );
  },
});
