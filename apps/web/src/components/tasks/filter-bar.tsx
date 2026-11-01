import { PlusIcon } from "@phosphor-icons/react";
import { FilterChip } from "@/components/tasks/filter-chip";
import { FilterMenu } from "@/components/tasks/filter-menu";
import { useTasks } from "@/components/tasks/tasks-context";
import { describeFilter } from "@/tasks/filter-choices";
import { clearFilters, removeFilter } from "@/tasks/view-edits";

export function FilterBar() {
  const { edit, nameOf, source, today, view } = useTasks();
  if (view.filters.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5 px-6 pb-3">
      {view.filters.flatMap((filter) => {
        const field = source.fields.find(
          (entry) => entry.id === filter.fieldId
        );
        return field === undefined
          ? []
          : [
              <FilterChip
                description={describeFilter(
                  filter,
                  field,
                  source,
                  today,
                  nameOf
                )}
                key={filter.fieldId}
                name={field.name}
                onRemove={() => edit(removeFilter(filter.fieldId))}
              />,
            ];
      })}
      <FilterMenu
        trigger={
          <>
            <PlusIcon />
            Add filter
          </>
        }
      />
      <span className="flex-1" />
      <button
        className="h-6 rounded-sm px-2 font-medium text-ink-muted text-xs outline-none hover:text-ink-secondary focus-visible:text-ink"
        onClick={() => edit(clearFilters)}
        type="button"
      >
        Clear
      </button>
    </div>
  );
}
