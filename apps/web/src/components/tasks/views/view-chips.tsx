import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { FilterMenu } from "@/components/tasks/menus/filter-menu";
import { PlusGlyph } from "@/components/tasks/table/sheet-icons";
import { useTasks } from "@/components/tasks/tasks-context";
import { FilterChip } from "@/components/tasks/views/chips/filter-chip";
import { clearFilters } from "@/tasks/views/view-edits";

const GHOST = cn(
  buttonVariants({ variant: "ghost", size: "compact-sm" }),
  "shrink-0 gap-1 px-1.5 font-normal text-ink-muted hover:text-ink [&_svg]:size-3"
);

export function ViewChips() {
  const { edit, source, view } = useTasks();
  const byId = new Map(source.fields.map((field) => [field.id, field]));
  const filters = view.filters.flatMap((filter) => {
    const field = byId.get(filter.fieldId);
    return field === undefined ? [] : [{ field, filter }];
  });
  if (filters.length === 0) {
    return null;
  }
  return (
    <div
      className="flex h-10 min-w-0 shrink-0 items-center gap-1.5"
      data-design="todo-chips"
    >
      {filters.map(({ field, filter }) => (
        <FilterChip field={field} filter={filter} key={filter.fieldId} />
      ))}
      <FilterMenu className={GHOST}>
        <PlusGlyph />
        Add filter
      </FilterMenu>
      <span className="grow" />
      <button
        className={GHOST}
        onClick={() => edit(clearFilters)}
        type="button"
      >
        Clear
      </button>
    </div>
  );
}
