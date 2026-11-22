import type { LabelView } from "@avazal/schema/ambient/api";
import {
  type DataColumn,
  DataTable,
} from "@avazal/ui/components/tables/data-table";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

const TIME = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
});

const percent = (value: number | undefined) =>
  value === undefined ? "—" : `${Math.round(value * 100)}%`;

function Cell({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <span
      className={cn(
        "flex min-w-0 items-center px-3 text-ink-secondary text-label tabular-nums",
        className
      )}
    >
      {children}
    </span>
  );
}

const probabilityColumn = (
  id: string,
  header: string,
  value: (row: LabelView) => number | undefined
): DataColumn<LabelView> => ({
  id,
  header,
  width: 88,
  cell: (row) => <Cell>{percent(value(row))}</Cell>,
});

const COLUMNS: readonly DataColumn<LabelView>[] = [
  {
    id: "time",
    header: "Time",
    width: 72,
    cell: (row) => <Cell>{TIME.format(row.createdAt)}</Cell>,
  },
  {
    id: "message",
    header: "Message",
    cell: (row) => (
      <Cell className="gap-2">
        <span className="text-ink-muted">{row.message.source}</span>
        <span className="truncate text-ink">{row.message.id}</span>
      </Cell>
    ),
  },
  {
    id: "type",
    header: "Type",
    width: 136,
    cell: (row) => (
      <Cell className="text-ink">{row.type.replace("_", " ")}</Cell>
    ),
  },
  probabilityColumn("typeP", "Type p", (row) => row.typeP),
  probabilityColumn("incident", "Incident", (row) => row.incidentP),
  probabilityColumn("asks", "Asks", (row) => row.asksActionP),
  {
    id: "source",
    header: "Source",
    width: 96,
    cell: (row) => <Cell>{row.source}</Cell>,
  },
  {
    id: "model",
    header: "Model",
    width: 112,
    cell: (row) => <Cell className="text-ink-muted">{row.model ?? "—"}</Cell>,
  },
];

export function AmbientLabelsTable({
  labels,
}: {
  readonly labels: readonly LabelView[];
}) {
  return (
    <DataTable
      columns={COLUMNS}
      label="Ambient labels"
      rowKey={(row) => `${row.message.source}:${row.message.id}`}
      rows={labels}
      variant="contained"
    />
  );
}
