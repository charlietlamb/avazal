import { ListActions } from "@avazal/ui/components/list/list-actions";
import { ListRow } from "@avazal/ui/components/list/list-row";
import { cn } from "@avazal/ui/lib/utils";
import type { CSSProperties, KeyboardEvent, ReactNode, Ref } from "react";

export interface DataColumn<Row> {
  readonly align?: "start" | "end";
  readonly cell: (row: Row) => ReactNode;
  readonly className?: string;
  readonly header: ReactNode;
  readonly id: string;
  readonly width?: number;
}

export type DataAttributes = Readonly<
  Record<`data-${string}`, string | undefined>
>;

export type DataBlock<Row> =
  | {
      readonly _tag: "Rows";
      readonly key: string;
      readonly rows: readonly Row[];
    }
  | {
      readonly _tag: "Full";
      readonly content: ReactNode;
      readonly key: string;
      readonly props?: DataAttributes;
    }
  | {
      readonly _tag: "Group";
      readonly header: ReactNode;
      readonly key: string;
      readonly rows: readonly Row[];
    };

const VARIANTS = {
  list: {
    head: "gap-4 px-3",
    headCell: "text-ink-subtle",
    row: "gap-4",
    cell: "",
    full: "px-3",
  },
  sheet: {
    head: "sticky top-0 z-3 border-border border-b bg-panel",
    headCell: "self-stretch text-ink-muted",
    row: "h-8 gap-0 rounded-none border-border-subtle border-b px-0 data-selected:ring-1 data-selected:ring-tab-edge data-selected:ring-inset",
    cell: "self-stretch",
    full: "h-8 border-border-subtle border-b",
  },
  contained: {
    head: "sticky top-0 z-3 bg-panel bg-linear-to-b from-fill-card to-fill-card shadow-head-rule",
    headCell: "self-stretch text-ink-muted not-first:shadow-lane",
    row: "h-auto min-h-9 gap-0 rounded-none px-0 shadow-rule has-focus-visible:bg-alpha-4 data-selected:bg-transparent data-selected:shadow-line",
    cell: "self-stretch not-first:shadow-lane",
    full: "shadow-rule data-bare:shadow-none",
  },
  rows: {
    head: "hidden",
    headCell: "",
    row: "h-9 gap-0 rounded-none px-0 shadow-rule has-focus-visible:bg-alpha-4 data-selected:bg-selected",
    cell: "self-stretch",
    full: "shadow-rule data-bare:shadow-none",
  },
} as const;

/* The outline sits over the content so the opaque sticky header can't hide its top edge. */
const FRAMES: Partial<Record<keyof typeof VARIANTS, string>> = {
  contained:
    "relative flex min-h-0 flex-col overflow-clip rounded-lg after:pointer-events-none after:absolute after:inset-0 after:z-3 after:rounded-lg after:shadow-frame [&>table>tbody:last-child>tr:last-child:not([data-selected])]:shadow-none",
  rows: "relative flex min-h-0 flex-col overflow-clip",
};

export type RowSpan<Row> =
  | { readonly _tag: "Rows"; readonly rows: readonly Row[] }
  | { readonly _tag: "Gap"; readonly height: number; readonly key: string };

export type DataTableVariant = keyof typeof VARIANTS;

const SCROLL_X =
  "@container overflow-x-auto [&_tbody]:min-w-(--table-min) [&_tr]:min-w-(--table-min) [&_tr>:nth-child(2)]:shadow-none!";

const FROZEN =
  "sticky left-0 z-1 [box-shadow:inherit] after:absolute after:inset-y-0 after:right-0 after:w-(--line-width) after:bg-(--divider-subtle)";

const FROZEN_HEAD = cn(FROZEN, "bg-inherit [background-image:inherit]");

const FROZEN_CELL = cn(
  FROZEN,
  "bg-panel group-hover/row:bg-linear-to-b group-hover/row:from-alpha-4 group-hover/row:to-alpha-4 group-has-focus-visible/row:bg-linear-to-b group-has-focus-visible/row:from-alpha-4 group-has-focus-visible/row:to-alpha-4"
);

const GROUP_BODY = "flex flex-col [view-timeline:--group_block]";

const groupHeader = (variant: DataTableVariant) =>
  cn(
    "group-handoff sticky z-2 bg-panel",
    variant === "rows"
      ? "top-0 [--group-top:0px]"
      : "top-8 [--group-top:--spacing(8)]"
  );

const laneClass = <Row,>(column: DataColumn<Row>) =>
  cn(
    "flex min-w-0 items-center gap-2 p-0 text-left font-normal",
    column.className === undefined && column.width === undefined
      ? "flex-1"
      : cn("shrink-0", column.className),
    column.align === "end" && "justify-end text-right"
  );

const laneStyle = <Row,>(column: DataColumn<Row>) =>
  column.width === undefined ? undefined : { width: column.width };

export function DataTable<Row>({
  actions,
  actionsClassName = "w-16",
  actionsHeader = null,
  actionsReveal = "hover",
  body,
  className,
  columns,
  frameClassName,
  frameDesign,
  headProps,
  isSelected,
  label,
  minWidth,
  onKeyDown,
  rowKey,
  rowOverlay,
  rowProps,
  rows,
  tableRef,
  variant = "list",
  windowRows,
}: {
  readonly actions?: (row: Row) => ReactNode;
  readonly actionsClassName?: string;
  readonly actionsHeader?: ReactNode;
  readonly actionsReveal?: "hover" | "always";
  readonly body?: readonly DataBlock<Row>[];
  readonly className?: string;
  readonly columns: readonly DataColumn<Row>[];
  readonly frameClassName?: string;
  readonly frameDesign?: string;
  readonly headProps?: DataAttributes;
  readonly isSelected?: (row: Row) => boolean;
  readonly label: string;
  readonly minWidth?: number;
  readonly onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
  readonly rowKey: (row: Row) => string;
  readonly rowOverlay?: (row: Row) => ReactNode;
  readonly rowProps?: (row: Row) => DataAttributes;
  readonly rows?: readonly Row[];
  readonly tableRef?: Ref<HTMLTableElement>;
  readonly variant?: DataTableVariant;
  readonly windowRows?: (rows: readonly Row[]) => readonly RowSpan<Row>[];
}) {
  const look = VARIANTS[variant];
  const scrolls = minWidth !== undefined;
  const frozenAt = (index: number, frozen: string) =>
    scrolls && index === 0 && frozen;
  const fullRow = (
    key: string,
    content: ReactNode,
    props?: DataAttributes,
    className?: string,
    cellClassName?: string
  ) => (
    <tr
      {...props}
      className={cn("flex items-center", look.full, className)}
      key={key}
    >
      <td
        className={cn(
          "sticky left-0 flex h-full min-w-0 items-center p-0",
          scrolls ? "w-[100cqw] shrink-0" : "flex-1",
          cellClassName
        )}
      >
        {content}
      </td>
    </tr>
  );
  const renderCells = (row: Row) => (
    <>
      {columns.map((column, index) => (
        <td
          className={cn(
            laneClass(column),
            look.cell,
            frozenAt(index, FROZEN_CELL)
          )}
          key={column.id}
          style={laneStyle(column)}
        >
          {index === 0 ? rowOverlay?.(row) : null}
          {column.cell(row)}
        </td>
      ))}
      {actions === undefined ? null : (
        <td className={cn("flex shrink-0 p-0", look.cell, actionsClassName)}>
          <ListActions className="w-full gap-2" reveal={actionsReveal}>
            {actions(row)}
          </ListActions>
        </td>
      )}
    </>
  );
  const listRows = (list: readonly Row[]) =>
    list.map((row) => (
      <ListRow
        {...rowProps?.(row)}
        className={look.row}
        key={rowKey(row)}
        render={<tr />}
        selected={isSelected?.(row) ?? false}
      >
        {renderCells(row)}
      </ListRow>
    ));
  const bodyRows = (list: readonly Row[]) =>
    (windowRows?.(list) ?? [{ _tag: "Rows", rows: list }]).flatMap((span) =>
      span._tag === "Gap" ? (
        <tr
          aria-hidden
          className="shrink-0"
          key={span.key}
          style={{ height: span.height }}
        />
      ) : (
        listRows(span.rows)
      )
    );
  const blocks = body ?? [{ _tag: "Rows", key: "rows", rows: rows ?? [] }];
  const table = (
    /* biome-ignore lint/a11y/noNoninteractiveElementInteractions: with onKeyDown the table is a grid whose cells take the arrow keys */
    <table
      aria-label={label}
      className={cn("flex flex-col", scrolls && SCROLL_X, className)}
      onKeyDown={onKeyDown}
      ref={tableRef}
      role={onKeyDown === undefined ? undefined : "grid"}
      style={
        scrolls
          ? ({ "--table-min": `${minWidth}px` } as CSSProperties)
          : undefined
      }
    >
      <thead className="contents">
        <tr
          {...headProps}
          className={cn("flex h-8 shrink-0 items-center", look.head)}
        >
          {columns.map((column, index) => (
            <th
              className={cn(
                laneClass(column),
                "truncate font-medium text-xs leading-4",
                look.headCell,
                frozenAt(index, FROZEN_HEAD)
              )}
              key={column.id}
              scope="col"
              style={laneStyle(column)}
            >
              {column.header}
            </th>
          ))}
          {actions === undefined ? null : (
            <td
              className={cn(
                "flex shrink-0 items-center",
                look.headCell,
                actionsClassName
              )}
            >
              {actionsHeader}
            </td>
          )}
        </tr>
      </thead>
      {blocks.map((block) =>
        block._tag === "Group" ? (
          <tbody className={GROUP_BODY} key={block.key}>
            {fullRow(
              "header",
              block.header,
              undefined,
              groupHeader(variant),
              "stuck:shadow-stuck"
            )}
            {bodyRows(block.rows)}
          </tbody>
        ) : (
          <tbody className="contents" key={block.key}>
            {block._tag === "Rows"
              ? bodyRows(block.rows)
              : fullRow(block.key, block.content, block.props)}
          </tbody>
        )
      )}
    </table>
  );
  const frame = FRAMES[variant];
  return frame === undefined ? (
    table
  ) : (
    <div className={cn(frame, frameClassName)} data-design={frameDesign}>
      {table}
    </div>
  );
}
