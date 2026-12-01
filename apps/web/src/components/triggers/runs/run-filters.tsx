import type { TriggerCause } from "@avazal/schema/agents/runs/run";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { FilterPill } from "@/components/chat/home/filter-pill";
import {
  CAUSE_LABEL,
  type EntryStatus,
  type RunFilters as Filters,
  STATUS_LABEL,
} from "@/triggers/trigger-runs";

const optionsOf = <Value extends string>(
  any: string,
  labels: Readonly<Record<Value, string>>
) => [
  { label: any, value: null },
  ...(Object.keys(labels) as Value[]).map((value) => ({
    label: labels[value],
    value,
  })),
];

const STATUS_OPTIONS = optionsOf<EntryStatus>("Any status", STATUS_LABEL);
const CAUSE_OPTIONS = optionsOf<TriggerCause>("Any source", CAUSE_LABEL);

export function RunFilters({
  filters,
  onChange,
  triggers,
}: {
  readonly filters: Filters;
  readonly onChange: (change: Partial<Filters>) => void;
  readonly triggers: readonly Trigger[];
}) {
  return (
    <div
      className="flex shrink-0 items-center gap-1.5"
      data-design="run-filters"
    >
      <FilterPill<TriggerId | null>
        label="Trigger"
        on={filters.triggerId !== null}
        onChange={(triggerId) => onChange({ triggerId })}
        options={[
          { label: "All triggers", value: null },
          ...triggers.map(({ id, name }) => ({ label: name, value: id })),
        ]}
        value={filters.triggerId}
      />
      <FilterPill<EntryStatus | null>
        label="Status"
        on={filters.status !== null}
        onChange={(status) => onChange({ status })}
        options={STATUS_OPTIONS}
        value={filters.status}
      />
      <FilterPill<TriggerCause | null>
        label="Source"
        on={filters.cause !== null}
        onChange={(cause) => onChange({ cause })}
        options={CAUSE_OPTIONS}
        value={filters.cause}
      />
    </div>
  );
}
