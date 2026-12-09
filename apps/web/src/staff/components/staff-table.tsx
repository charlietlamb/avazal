import {
  type DataColumn,
  DataTable,
} from "@avazal/ui/components/tables/data-table";
import type { CSSProperties } from "react";

export const staffRowLinkClass =
  "flex w-full min-w-0 outline-none after:absolute after:inset-0";

export function StaffTable<Row>({
  columns,
  label,
  minFlexibleWidth = 168,
  rowKey,
  rows,
}: {
  readonly columns: readonly DataColumn<Row>[];
  readonly label: string;
  readonly minFlexibleWidth?: number;
  readonly rowKey: (row: Row) => string;
  readonly rows: readonly Row[];
}) {
  const minWidth = columns.reduce(
    (width, column) => width + (column.width ?? minFlexibleWidth),
    24 + (columns.length - 1) * 16
  );

  return (
    <div
      className="min-w-0 shrink-0 overflow-x-auto"
      style={{ "--staff-table-min": `${minWidth}px` } as CSSProperties}
    >
      <DataTable
        className="min-w-(--staff-table-min) [&_tr]:has-focus-visible:bg-alpha-4"
        columns={columns}
        label={label}
        rowKey={rowKey}
        rows={rows}
      />
    </div>
  );
}
