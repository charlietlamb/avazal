import { ListActions } from "@avazal/ui/components/list/list-actions";
import { ListRow } from "@avazal/ui/components/list/list-row";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export interface DataColumn<Row> {
  readonly align?: "start" | "end";
  readonly cell: (row: Row) => ReactNode;
  readonly className?: string;
  readonly header: ReactNode;
  readonly id: string;
}

const VARIANTS = {
  list: { head: "gap-4 px-3", headCell: "", row: "gap-4", cell: "" },
  sheet: {
    head: "border-border-subtle border-b",
    headCell: "px-3",
    row: "gap-0 px-0",
    cell: "self-stretch",
  },
} as const;

export type DataTableVariant = keyof typeof VARIANTS;

const laneClass = <Row,>(column: DataColumn<Row>) =>
  cn(
    "flex min-w-0 items-center gap-2 p-0 text-left font-normal",
    column.className === undefined
      ? "flex-1"
      : cn("shrink-0", column.className),
    column.align === "end" && "justify-end text-right"
  );

export function DataTable<Row>({
  actions,
  actionsClassName = "w-16",
  className,
  columns,
  isSelected,
  label,
  rowKey,
  rowOverlay,
  rows,
  variant = "list",
}: {
  readonly actions?: (row: Row) => ReactNode;
  readonly actionsClassName?: string;
  readonly className?: string;
  readonly columns: readonly DataColumn<Row>[];
  readonly isSelected?: (row: Row) => boolean;
  readonly label: string;
  readonly rowKey: (row: Row) => string;
  readonly rowOverlay?: (row: Row) => ReactNode;
  readonly rows: readonly Row[];
  readonly variant?: DataTableVariant;
}) {
  const look = VARIANTS[variant];
  return (
    <table aria-label={label} className={cn("flex flex-col", className)}>
      <thead className="contents">
        <tr className={cn("flex h-8 shrink-0 items-center", look.head)}>
          {columns.map((column) => (
            <th
              className={cn(
                laneClass(column),
                "truncate font-medium text-ink-subtle text-xs leading-4",
                look.headCell
              )}
              key={column.id}
              scope="col"
            >
              {column.header}
            </th>
          ))}
          {actions === undefined ? null : (
            <td aria-hidden className={cn("shrink-0", actionsClassName)} />
          )}
        </tr>
      </thead>
      <tbody className="contents">
        {rows.map((row) => (
          <ListRow
            className={look.row}
            key={rowKey(row)}
            render={<tr />}
            selected={isSelected?.(row) ?? false}
          >
            {columns.map((column, index) => (
              <td className={cn(laneClass(column), look.cell)} key={column.id}>
                {index === 0 ? rowOverlay?.(row) : null}
                {column.cell(row)}
              </td>
            ))}
            {actions === undefined ? null : (
              <td className={cn("flex shrink-0 p-0", actionsClassName)}>
                <ListActions className="w-full gap-2">
                  {actions(row)}
                </ListActions>
              </td>
            )}
          </ListRow>
        ))}
      </tbody>
    </table>
  );
}
