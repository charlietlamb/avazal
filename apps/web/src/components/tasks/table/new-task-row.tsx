import type { TaskField } from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { TaskCheckbox } from "@/components/tasks/cells/task-checkbox";
import { PlusGlyph } from "@/components/tasks/table/sheet-icons";
import { useTasks } from "@/components/tasks/tasks-context";
import { parseValueInput } from "@/tasks/cells/value-input";

const ROW = "flex h-8 w-full items-center gap-2.5 pl-3.5";

export function NewTaskRow({ titleField }: { readonly titleField: TaskField }) {
  const { adding, create, doneField, setAdding } = useTasks();
  const commit = (raw: string) => {
    const value = parseValueInput("Text", raw, 0);
    if (value !== null && value._tag !== "Empty") {
      create({ [titleField.id]: value });
    }
  };
  if (adding) {
    return (
      <span className={cn(ROW, "bg-selected")} data-design="todo-new-row">
        {doneField === undefined ? null : <TaskCheckbox checked={false} />}
        <input
          aria-label="New item"
          autoFocus
          className="h-full min-w-0 flex-1 bg-transparent text-ink text-label leading-4.5 outline-none placeholder:text-ink-faint"
          onBlur={(event) => {
            commit(event.currentTarget.value);
            setAdding(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit(event.currentTarget.value);
              event.currentTarget.value = "";
            }
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              event.currentTarget.value = "";
              setAdding(false);
            }
          }}
        />
      </span>
    );
  }
  return (
    <button
      className={cn(
        ROW,
        "text-ink-subtle outline-none hover:text-ink-muted focus-visible:text-ink-muted"
      )}
      data-design="todo-new-row"
      onClick={() => setAdding(true)}
      type="button"
    >
      <PlusGlyph />
      <span className="text-label leading-4.5">New item</span>
    </button>
  );
}
