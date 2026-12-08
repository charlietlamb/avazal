import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { ChipCloseGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { TableToolbar } from "@avazal/ui/components/table-toolbar/table-toolbar";
import { pillClass } from "@avazal/ui/lib/pill";
import { cn } from "@avazal/ui/lib/utils";
import { useRef } from "react";
import {
  CAUSE_LABEL,
  type EntryStatus,
  type RunFilters as Filters,
} from "@/triggers/trigger-runs";
import { useTriggersBackend } from "@/triggers/triggers-backend";

const pill = pillClass({ variant: "filter" }, "h-6.5 rounded-full");
const sourcePill = pillClass(
  { on: true, variant: "action" },
  "h-6.5 rounded-full"
);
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
  const { key, runWords } = useTriggersBackend();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selected = triggers.find(({ id }) => id === filters.triggerId);
  const source = filters.cause === null ? null : CAUSE_LABEL[filters.cause];
  return (
    <div
      className={cn(
        "flex shrink-0 flex-wrap items-center gap-2",
        key === "ledger" && "min-w-0 max-w-full"
      )}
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
          ...runWords.statuses.map((value) => ({
            label: runWords.labels[value],
            value,
          })),
        ]}
        value={filters.status}
      />
      {source === null ? null : (
        <button
          aria-label={`Clear Source filter: ${source}`}
          className={sourcePill}
          onClick={() => {
            triggerRef.current?.focus();
            onClearSource();
          }}
          type="button"
        >
          Source: {source}
          <ChipCloseGlyph className="size-2.5 text-icon" />
        </button>
      )}
    </div>
  );
}
