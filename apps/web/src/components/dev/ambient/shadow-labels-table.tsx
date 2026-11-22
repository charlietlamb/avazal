import type { ShadowLabel } from "@avazal/schema/ambient/api";
import type { LabelSource } from "@avazal/schema/ambient/classification";
import { Badge } from "@avazal/ui/components/badge/badge";
import {
  type DataColumn,
  DataTable,
} from "@avazal/ui/components/tables/data-table";
import type { BadgeTone } from "@avazal/ui/lib/styles/buttons/badge-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { typeName } from "@/components/dev/ambient/type-name";

const SOURCE_TONE: Readonly<Record<LabelSource, BadgeTone<"state">>> = {
  jev: "ai",
  rule: "neutral",
  fallback: "neutral",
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

const lane = (content: ReactNode, end = false) => (
  <span
    className={cn(
      "flex h-full min-w-0 flex-1 items-center gap-2 px-3",
      end && "justify-end"
    )}
  >
    {content}
  </span>
);

const COLUMNS: readonly DataColumn<ShadowLabel>[] = [
  {
    id: "at",
    header: lane("Time"),
    width: 88,
    cell: (row) => lane(muted(TIME.format(row.at))),
  },
  {
    id: "message",
    header: lane("Message"),
    cell: (row) =>
      lane(
        <>
          <Badge size="sm" variant="chip">
            {row.message.source}
          </Badge>
          <span className="truncate font-mono text-ink-secondary text-xs">
            {row.message.id}
          </span>
        </>
      ),
  },
  {
    id: "type",
    header: lane("Type"),
    width: 184,
    cell: (row) =>
      lane(
        <>
          <span className="text-ink text-label">{typeName(row.type)}</span>
          {muted(percent(row.typeP))}
        </>
      ),
  },
  {
    id: "incident",
    header: lane("Incident", true),
    width: 96,
    align: "end",
    cell: (row) => lane(muted(percent(row.incidentP)), true),
  },
  {
    id: "action",
    header: lane("Asks action", true),
    width: 112,
    align: "end",
    cell: (row) => lane(muted(percent(row.asksActionP)), true),
  },
  {
    id: "source",
    header: lane("Source"),
    width: 104,
    cell: (row) =>
      lane(
        <Badge tone={SOURCE_TONE[row.source]} variant="state">
          {row.source}
        </Badge>
      ),
  },
  {
    id: "priority",
    header: lane("Priority"),
    width: 176,
    cell: (row) =>
      lane(
        row.verdict === null ? null : (
          <>
            <span className="text-ink text-label">{row.verdict.priority}</span>
            {muted(row.verdict.reason.replaceAll("_", " "))}
          </>
        )
      ),
  },
  {
    id: "links",
    header: lane("Links"),
    width: 200,
    cell: (row) =>
      lane(
        row.links.map((link) => (
          <Badge key={link.id} size="sm" title={link.basis} variant="chip">
            {link.target.title}
          </Badge>
        ))
      ),
  },
  {
    id: "matches",
    header: lane("Matches"),
    width: 200,
    cell: (row) =>
      lane(
        row.matches.map((match) => (
          <Badge key={match.id} size="sm" variant="chip">
            {match.name}
          </Badge>
        ))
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
