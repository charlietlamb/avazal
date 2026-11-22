import type { Filter } from "@avazal/schema/filters/filter";
import {
  addFilter,
  removeFilter,
} from "@avazal/ui/lib/table-toolbar/filter-list";
import { useTableToolbar } from "@avazal/ui/lib/table-toolbar/table-toolbar-context";
import { TriggerPill } from "@/components/triggers/pills/trigger-pill";
import { valuesOf } from "@/triggers/trigger-sentence";

export function AboutPill({ filter }: { readonly filter: Filter }) {
  const { actions, state } = useTableToolbar();
  const text = filter.op._tag === "Contains" ? filter.op.text : "";
  return (
    <TriggerPill className="focus-within:inset-ring-ink-muted">
      <input
        aria-label="About"
        autoFocus={text === ""}
        className="field-sizing-content min-w-16 max-w-56 bg-transparent text-ink-muted outline-none placeholder:text-ink-faint"
        onBlur={() => {
          if (valuesOf(filter).length === 0) {
            actions.setFilters(removeFilter(state.filters, filter.fieldId));
          }
        }}
        onChange={(event) =>
          actions.setFilters(
            addFilter(state.filters, {
              fieldId: filter.fieldId,
              op: { _tag: "Contains", text: event.currentTarget.value },
            })
          )
        }
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === "Escape") {
            event.currentTarget.blur();
          }
        }}
        placeholder="a topic"
        value={text}
      />
    </TriggerPill>
  );
}
