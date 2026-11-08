import type { TaskField, TaskSort } from "@avazal/schema/tasks/tasks";
import { ChipCloseGlyph } from "@/components/tasks/table/sheet-icons";
import { useTasks } from "@/components/tasks/tasks-context";
import { describeFilter } from "@/tasks/filters/filter-choices";
import {
  clearFilters,
  clearSort,
  removeFilter,
} from "@/tasks/views/view-edits";

const CHIP =
  "flex h-6 shrink-0 items-center gap-1.25 rounded-sm bg-chip px-2 font-medium text-ink-body text-xs leading-4";

const SORT_WORDS: Partial<
  Record<TaskField["type"]["_tag"], readonly [string, string]>
> = {
  Date: ["soonest first", "latest first"],
  Number: ["lowest first", "highest first"],
  Text: ["A to Z", "Z to A"],
  Person: ["A to Z", "Z to A"],
};

export const sortLabel = (field: TaskField, sort: TaskSort) => {
  const [up, down] = SORT_WORDS[field.type._tag] ?? ["ascending", "descending"];
  return `${field.name}, ${sort.direction === "asc" ? up : down}`;
};

function Chip({
  label,
  onRemove,
}: {
  readonly label: string;
  readonly onRemove: () => void;
}) {
  return (
    <span className={CHIP} data-design="todo-chip">
      <span className="whitespace-nowrap">{label}</span>
      <button
        aria-label={`Remove ${label}`}
        className="flex rounded-xs text-ink-muted outline-none hover:text-ink-secondary focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
        onClick={onRemove}
        type="button"
      >
        <ChipCloseGlyph />
      </button>
    </span>
  );
}

export function ViewChips() {
  const { edit, nameOf, source, today, view } = useTasks();
  const byId = new Map(source.fields.map((field) => [field.id, field]));
  const [sort] = view.sorts;
  const sortField = sort === undefined ? undefined : byId.get(sort.fieldId);
  const filters = view.filters.flatMap((filter) => {
    const field = byId.get(filter.fieldId);
    return field === undefined ? [] : [{ filter, field }];
  });
  if (filters.length === 0 && sortField === undefined) {
    return null;
  }
  return (
    <div className="flex min-w-0 shrink items-center gap-1.5 overflow-hidden">
      <span className="mx-2 h-4 w-px shrink-0 bg-border" />
      {filters.map(({ field, filter }) => (
        <Chip
          key={filter.fieldId}
          label={`${field.name} ${describeFilter(filter, field, source, today, nameOf)}`}
          onRemove={() => edit(removeFilter(filter.fieldId))}
        />
      ))}
      {sort === undefined || sortField === undefined ? null : (
        <Chip
          label={sortLabel(sortField, sort)}
          onRemove={() => edit(clearSort)}
        />
      )}
      {filters.length === 0 ? null : (
        <button
          className="shrink-0 rounded-xs pl-2 font-medium text-ink-muted text-xs leading-4 outline-none hover:text-ink-secondary focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
          onClick={() => edit(clearFilters)}
          type="button"
        >
          Clear
        </button>
      )}
    </div>
  );
}
