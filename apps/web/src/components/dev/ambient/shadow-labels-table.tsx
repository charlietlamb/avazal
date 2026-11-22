import type { ShadowLabel } from "@avazal/schema/ambient/api";
import type { LabelSource } from "@avazal/schema/ambient/classification";
import { Badge } from "@avazal/ui/components/badge/badge";
import {
  type DataColumn,
  DataTable,
} from "@avazal/ui/components/tables/data-table";
import type { BadgeTone } from "@avazal/ui/lib/styles/buttons/badge-styles";
import { typeName } from "@/components/dev/ambient/type-name";

const SOURCE_TONE: Readonly<Record<LabelSource, BadgeTone<"state">>> = {
  jev: "ai",
  rule: "neutral",
  fallback: "attention",
};

const TIME = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
});

const percent = (value: number | undefined) =>
  value === undefined ? "" : `${Math.round(value * 100)}%`;

const muted = (text: string) => (
  <span className="truncate text-ink-muted text-xs tabular-nums">{text}</span>
);

const COLUMNS: readonly DataColumn<ShadowLabel>[] = [
  {
    id: "at",
    header: "Time",
    width: 64,
    cell: (row) => muted(TIME.format(row.at)),
  },
  {
    id: "message",
    header: "Message",
    cell: (row) => (
      <span className="flex min-w-0 items-center gap-2">
        <Badge size="sm" variant="chip">
          {row.message.source}
        </Badge>
        <span className="truncate font-mono text-ink-secondary text-xs">
          {row.message.id}
        </span>
      </span>
    ),
  },
  {
    id: "type",
    header: "Type",
    width: 168,
    cell: (row) => (
      <span className="flex items-center gap-2">
        <span className="text-ink text-label">{typeName(row.type)}</span>
        {muted(percent(row.typeP))}
      </span>
    ),
  },
  {
    id: "incident",
    header: "Incident",
    width: 72,
    align: "end",
    cell: (row) => muted(percent(row.incidentP)),
  },
  {
    id: "action",
    header: "Asks action",
    width: 88,
    align: "end",
    cell: (row) => muted(percent(row.asksActionP)),
  },
  {
    id: "source",
    header: "Source",
    width: 88,
    cell: (row) => (
      <Badge tone={SOURCE_TONE[row.source]} variant="state">
        {row.source}
      </Badge>
    ),
  },
  {
    id: "matches",
    header: "Matches",
    width: 200,
    cell: (row) => (
      <span className="flex min-w-0 gap-1">
        {row.matches.map((match) => (
          <Badge key={match.id} size="sm" variant="chip">
            {match.name}
          </Badge>
        ))}
      </span>
    ),
  },
];

const keyOf = ({ message }: ShadowLabel) =>
  `${message.source}:${message.conversationId}:${message.id}`;

export function ShadowLabelsTable({
  labels,
}: {
  readonly labels: readonly ShadowLabel[];
}) {
  return (
    <DataTable
      columns={COLUMNS}
      label="Shadow labels"
      rowKey={keyOf}
      rows={labels}
      variant="contained"
    />
  );
}
