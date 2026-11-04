import type { TaskField } from "@avazal/schema/tasks";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { useTasks } from "@/components/tasks/tasks-context";
import { showColumn, toggleHidden } from "@/tasks/view-edits";

const noteOf = (
  field: TaskField,
  hidden: readonly string[],
  dropped: readonly TaskField[]
) => {
  if (hidden.includes(field.id)) {
    return "Hidden";
  }
  return dropped.some((entry) => entry.id === field.id) ? "No room" : null;
};

export function ColumnsMenu({
  dropped,
}: {
  readonly dropped: readonly TaskField[];
}) {
  const { edit, source, view } = useTasks();
  const fields = source.fields.filter(
    (field) => field.role !== "title" && field.role !== "done"
  );
  const count = dropped.length + view.hidden.length;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`${count} more columns`}
        className="relative flex h-5 shrink-0 items-center rounded-sm bg-chip px-1.25 font-medium text-2xs text-ink-muted leading-3.5 outline-none hover:text-ink-secondary focus-visible:inset-ring focus-visible:inset-ring-ring"
        data-design="todo-more"
      >
        +{count}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {fields.map((field) => {
          const note = noteOf(field, view.hidden, dropped);
          const hidden = note === "Hidden";
          return (
            <DropdownMenuCheckboxItem
              checked={note === null}
              closeOnClick={false}
              disabled={note === "No room"}
              key={field.id}
              onCheckedChange={() =>
                edit(hidden ? showColumn(field.id) : toggleHidden(field.id))
              }
            >
              <span className="min-w-0 flex-1 truncate">{field.name}</span>
              {note === null ? null : (
                <span className="text-ink-subtle text-xs leading-4">
                  {note}
                </span>
              )}
            </DropdownMenuCheckboxItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
