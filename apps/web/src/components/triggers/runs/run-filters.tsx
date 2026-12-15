import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Pill } from "@avazal/ui/components/pill/pill";
import { ChipCloseGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { TableToolbar } from "@avazal/ui/components/table-toolbar/table-toolbar";
import { pillClass } from "@avazal/ui/lib/pill";
import { useRef } from "react";
import type { Trigger } from "@/triggers/trigger-model";
import {
  AGENT_RUN_WORDS,
  CAUSE_LABEL,
  type EntryStatus,
  type RunFilters as Filters,
} from "@/triggers/trigger-runs";

const OUTCOMES: readonly EntryStatus[] = [
  "running",
  "failed",
  "undelivered",
  "skipped",
  "done",
];

const pill = pillClass({ variant: "filter" }, "h-6.5 rounded-full");
const triggerPill = pillClass(
  { variant: "filter" },
  "h-6.5 min-w-0 max-w-56 shrink rounded-full"
);

export function RunFilters({
  filters,
  onChange,
  onClearSource,
  triggers,
}: {
  readonly filters: Filters;
  readonly onChange: (change: Partial<Omit<Filters, "cause">>) => void;
  readonly onClearSource: () => void;
  readonly triggers: readonly Trigger[];
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selected = triggers.find(({ id }) => id === filters.triggerId);
  const source = filters.cause === null ? null : CAUSE_LABEL[filters.cause];
  return (
    <div
      className="flex shrink-0 flex-wrap items-center gap-2"
      data-design="run-filters"
    >
      <TableToolbar.Choice<TriggerId | null>
        className={triggerPill}
        label="Trigger"
        onChange={(triggerId) => onChange({ triggerId })}
        options={[
          { label: "All triggers", value: null },
          ...triggers.map(({ id, name }) => ({ label: name, value: id })),
        ]}
        ref={triggerRef}
        value={filters.triggerId}
      >
        <span className="truncate">{selected?.name ?? "All triggers"}</span>
      </TableToolbar.Choice>
      <TableToolbar.Choice<EntryStatus | null>
        className={pill}
        label="Outcome"
        onChange={(status) => onChange({ status })}
        options={[
          { label: "All outcomes", value: null },
          ...OUTCOMES.map((value) => ({
            label: AGENT_RUN_WORDS.labels[value],
            value,
          })),
        ]}
        value={filters.status}
      />
      {source === null ? null : (
        <Pill
          aria-label={`Clear Source filter: ${source}`}
          className="h-6.5 rounded-full"
          on
          onClick={() => {
            triggerRef.current?.focus();
            onClearSource();
          }}
          render={<button type="button" />}
          variant="action"
        >
          Source: {source}
          <ChipCloseGlyph className="size-2.5 text-icon" />
        </Pill>
      )}
    </div>
  );
}
