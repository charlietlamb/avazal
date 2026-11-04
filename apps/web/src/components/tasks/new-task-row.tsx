import type { TaskField } from "@avazal/schema/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { FULL_ROW } from "@/components/tasks/group-header";
import { KeyHints } from "@/components/tasks/key-hints";
import { PlusGlyph } from "@/components/tasks/sheet-icons";
import { TaskCheckbox } from "@/components/tasks/task-checkbox";
import { useTasks } from "@/components/tasks/tasks-context";
import { parseValueInput } from "@/tasks/value-input";

export function NewTaskRow({ titleField }: { readonly titleField: TaskField }) {
  const { adding, create, doneField, setAdding } = useTasks();
  if (adding) {
    const commit = (raw: string) => {
      const value = parseValueInput("Text", raw, 0);
      if (value === null || value._tag === "Empty") {
        setAdding(false);
        return;
      }
      create({ [titleField.id]: value });
    };
    return (
      <span className={cn(FULL_ROW, "relative inset-ring inset-ring-ring")}>
        {doneField === undefined ? null : <TaskCheckbox checked={false} />}
        <input
          aria-label="New item"
          autoFocus
          className="h-full min-w-0 flex-1 bg-transparent text-ink text-label leading-4.5 outline-none placeholder:text-ink-subtle"
          onBlur={() => setAdding(false)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit(event.currentTarget.value);
              event.currentTarget.value = "";
            }
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setAdding(false);
            }
          }}
          placeholder="Name the item, then press Enter"
        />
        <KeyHints className="absolute top-full right-3 z-10 mt-2" save="Add" />
      </span>
    );
  }
  return (
    <button
      className={cn(
        FULL_ROW,
        "text-ink-subtle outline-none hover:text-ink-muted focus-visible:text-ink-muted"
      )}
      onClick={() => setAdding(true)}
      type="button"
    >
      <PlusGlyph />
      <span className="text-label leading-4.5">New item</span>
    </button>
  );
}
