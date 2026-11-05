import { FilterChip } from "@/components/tasks/filter-chip";
import { FilterMenu } from "@/components/tasks/filter-menu";
import { SmallPlusGlyph } from "@/components/tasks/sheet-icons";
import { useTasks } from "@/components/tasks/tasks-context";
import { describeFilter } from "@/tasks/filter-choices";
import { clearFilters, removeFilter } from "@/tasks/view-edits";

const QUIET =
  "flex h-6 shrink-0 items-center rounded-sm font-medium text-ink-muted text-xs leading-4 outline-none hover:text-ink-secondary focus-visible:bg-alpha-4";

export function FilterBar() {
  const { edit, nameOf, source, today, view } = useTasks();
  if (view.filters.length === 0) {
    return null;
  }
  return (
    <div
      className="flex h-8 shrink-0 items-center gap-1.5 px-6 pb-2"
      data-design="todo-filter-bar"
    >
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
        className={`${QUIET} gap-1 px-1.5 [&_svg]:text-icon`}
        design="todo-add-filter"
        trigger={
          <>
            <SmallPlusGlyph />
            Add filter
          </>
        }
      />
      <span className="flex-1" />
      <button
        className={`${QUIET} px-2`}
        onClick={() => edit(clearFilters)}
        type="button"
      >
        Clear
      </button>
    </div>
  );
}
