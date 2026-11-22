import { cn } from "@avazal/ui/lib/utils";
import { FilterMenu } from "@/components/tasks/menus/filter-menu";
import { PlusGlyph } from "@/components/tasks/table/sheet-icons";
import { useTasks } from "@/components/tasks/tasks-context";
import { TOOL } from "@/components/tasks/tool-class";
import { FilterChip } from "@/components/tasks/views/chips/filter-chip";
import { ViewSave } from "@/components/tasks/views/view-save";
import { clearFilters } from "@/tasks/views/view-edits";

export function ViewChips() {
  const { edit, slackView, source, view } = useTasks();
  const byId = new Map(source.fields.map((field) => [field.id, field]));
  const filters = view.filters.flatMap((filter) => {
    const field = byId.get(filter.fieldId);
    return field === undefined ? [] : [{ field, filter }];
  });
  const saving = slackView.writable && slackView.changed;
  if (filters.length === 0 && !saving) {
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
      <FilterMenu className={cn(TOOL, "size-6")} label="Add filter">
        <PlusGlyph className="size-3" />
      </FilterMenu>
      <span className="grow" />
      {filters.length === 0 ? null : (
        <button
          className="shrink-0 rounded-xs px-1 font-medium text-ink-faint text-xs leading-4 outline-none hover:text-ink-secondary focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
          onClick={() => edit(clearFilters)}
          type="button"
        >
          Clear
        </button>
      )}
      <ViewSave />
    </div>
  );
}
