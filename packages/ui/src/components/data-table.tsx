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

export interface DataSection<Row> {
  readonly header: ReactNode;
  readonly key: string;
  readonly rows: readonly Row[];
}

const VARIANTS = {
  list: {
    head: "gap-4 px-3",
    headCell: "",
    row: "gap-4",
    cell: "",
    full: "px-3",
  },
  sheet: {
    head: "border-border-subtle border-b",
    headCell: "px-3",
    row: "gap-0 px-0",
    cell: "self-stretch",
    full: "px-3",
  },
  grid: {
    head: "h-9 border-border border-b bg-chip",
    headCell:
      "self-stretch border-border border-r px-3 font-semibold text-ink-body text-label last:border-r-0",
    row: "h-9 gap-0 rounded-none border-border border-b px-0",
    cell: "self-stretch border-border border-r last:border-r-0",
    full: "h-9 border-border border-b px-3 last:border-b-0",
  },
} as const;

export type DataTableVariant = keyof typeof VARIANTS;

const FROZEN = "sticky left-0 z-1 bg-panel";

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
  footer,
  frozen = false,
  isSelected,
  label,
  rowKey,
  rowOverlay,
  rows,
  sections,
  variant = "list",
}: {
  readonly actions?: (row: Row) => ReactNode;
  readonly actionsClassName?: string;
  readonly className?: string;
  readonly columns: readonly DataColumn<Row>[];
  readonly footer?: ReactNode;
  readonly frozen?: boolean;
  readonly isSelected?: (row: Row) => boolean;
  readonly label: string;
  readonly rowKey: (row: Row) => string;
  readonly rowOverlay?: (row: Row) => ReactNode;
  readonly rows?: readonly Row[];
  readonly sections?: readonly DataSection<Row>[];
  readonly variant?: DataTableVariant;
}) {
  const look = VARIANTS[variant];
  const frozenAt = (index: number) => frozen && index === 0 && FROZEN;
  const fullRow = (key: string, content: ReactNode) => (
    <tr className={cn("flex items-center", look.full)} key={key}>
      <td className="sticky left-3 flex h-full min-w-0 items-center p-0">
        {content}
      </td>
    </tr>
  );
  const bodyRows = (list: readonly Row[]) =>
    list.map((row) => (
      <ListRow
        className={look.row}
        key={rowKey(row)}
        render={<tr />}
        selected={isSelected?.(row) ?? false}
      >
        {columns.map((column, index) => (
          <td
            className={cn(laneClass(column), look.cell, frozenAt(index))}
            key={column.id}
          >
            {index === 0 ? rowOverlay?.(row) : null}
            {column.cell(row)}
          </td>
        ))}
        {actions === undefined ? null : (
          <td className={cn("flex shrink-0 p-0", actionsClassName)}>
            <ListActions className="w-full gap-2">{actions(row)}</ListActions>
          </td>
        )}
      </ListRow>
    ));
  return (
    <table aria-label={label} className={cn("flex flex-col", className)}>
      <thead className="contents">
        <tr className={cn("flex h-8 shrink-0 items-center", look.head)}>
          {columns.map((column, index) => (
            <th
              className={cn(
                laneClass(column),
                "truncate font-medium text-ink-subtle text-xs leading-4",
                look.headCell,
                frozenAt(index),
                frozen &&
                  index === 0 &&
                  "before:pointer-events-none before:absolute before:inset-0 before:bg-chip"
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
        {sections === undefined
          ? bodyRows(rows ?? [])
          : sections.flatMap((section) => [
              fullRow(`section:${section.key}`, section.header),
              ...bodyRows(section.rows),
            ])}
        {footer === undefined ? null : fullRow("footer", footer)}
      </tbody>
    </table>
  );
}
