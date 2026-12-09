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
  const tracks = columns
    .map(({ align, width }) => {
      if (align === "end") {
        return "max-content";
      }
      return width === undefined
        ? `minmax(${minFlexibleWidth}px, 1fr)`
        : `${width}px`;
    })
    .join(" ");

  return (
    <div
      className="min-w-0 shrink-0 overflow-x-auto"
      style={{ "--staff-tracks": tracks } as CSSProperties}
    >
      <DataTable
        className="grid! [&_tr]:grid! grid-cols-(--staff-tracks) gap-x-4 [&_tr]:col-span-full [&_tr]:grid-cols-subgrid [&_tr]:has-focus-visible:bg-alpha-4"
        columns={columns}
        label={label}
        rowKey={rowKey}
        rows={rows}
      />
    </div>
  );
}
