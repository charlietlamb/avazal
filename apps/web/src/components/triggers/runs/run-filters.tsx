import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { TableToolbar } from "@avazal/ui/components/table-toolbar/table-toolbar";
import { pillClass } from "@avazal/ui/lib/pill";
import {
  type EntryStatus,
  type RunFilters as Filters,
  STATUS_LABEL,
} from "@/triggers/trigger-runs";

const OUTCOMES = [
  { label: "All outcomes", value: null },
  ...(Object.keys(STATUS_LABEL) as EntryStatus[]).map((value) => ({
    label: STATUS_LABEL[value],
    value,
  })),
];

const pill = pillClass({ variant: "filter" }, "h-6.5 rounded-pill");
const triggerPill = pillClass(
  { variant: "filter" },
  "h-6.5 min-w-0 max-w-56 shrink rounded-pill"
);

export function RunFilters({
  filters,
  onChange,
  triggers,
}: {
  readonly filters: Filters;
  readonly onChange: (change: Partial<Filters>) => void;
  readonly triggers: readonly Trigger[];
}) {
  const selected = triggers.find(({ id }) => id === filters.triggerId);
  return (
    <div className="flex shrink-0 items-center gap-2" data-design="run-filters">
      <TableToolbar.Choice<TriggerId | null>
        className={triggerPill}
        label="Trigger"
        onChange={(triggerId) => onChange({ triggerId })}
        options={[
          { label: "All triggers", value: null },
          ...triggers.map(({ id, name }) => ({ label: name, value: id })),
        ]}
        value={filters.triggerId}
      >
        <span className="truncate">{selected?.name ?? "All triggers"}</span>
      </TableToolbar.Choice>
      <TableToolbar.Choice<EntryStatus | null>
        className={pill}
        label="Outcome"
        onChange={(status) => onChange({ status })}
        options={OUTCOMES}
        value={filters.status}
      />
    </div>
  );
}
