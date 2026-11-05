import { EMPTY_VALUE, type Task, type TaskField } from "@avazal/schema/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { CellInput } from "@/components/tasks/cell-input";
import { RichLine } from "@/components/tasks/rich-line";
import { TaskCheck } from "@/components/tasks/task-check";
import { useTasks } from "@/components/tasks/tasks-context";
import { editableText } from "@/tasks/editable-text";
import { isTaskDone } from "@/tasks/task-done";
import { parseValueInput, sameValue } from "@/tasks/value-input";

export const PANE_TITLE = "pane-title";

export function TaskPaneTitle({
  field,
  task,
}: {
  readonly field: TaskField;
  readonly task: Task;
}) {
  const { doneField, editing, nameOf, save, setEditing } = useTasks();
  const done = isTaskDone(task, doneField);
  const value = task.values[field.id] ?? EMPTY_VALUE;
  const initial = editableText(value, nameOf);
  const renaming =
    editing?.itemId === task.id && editing.fieldId === PANE_TITLE;
  return (
    <div
      className={cn(
        "flex shrink-0 gap-2.5 px-5 pt-4 pb-3",
        renaming && "bg-selected"
      )}
      data-design="todo-pane-title"
    >
      {doneField === undefined ? null : (
        <span className="flex shrink-0 pt-1">
          <TaskCheck done={done} size="pane" task={task} />
        </span>
      )}
      {renaming ? (
        <CellInput
          className="font-medium text-title leading-5.5"
          initial={initial}
          label="Rename item"
          onExit={(exit, raw) => {
            const next = parseValueInput("Text", raw, 0);
            const changed =
              next !== null &&
              raw.trim() !== initial.trim() &&
              !sameValue(value, next);
            if (exit !== "cancel" && changed) {
              save(task.id, field.id, next);
            }
            setEditing(null);
            return true;
          }}
          wrap
        />
      ) : (
        <button
          className={cn(
            "min-w-0 flex-1 text-left font-medium text-title leading-5.5 outline-none focus-visible:underline [&_.truncate]:whitespace-normal [&_.truncate]:[overflow-wrap:anywhere]",
            done ? "text-ink-faint" : "text-ink"
          )}
          disabled={!field.editable}
          onClick={() => setEditing({ itemId: task.id, fieldId: PANE_TITLE })}
          type="button"
        >
          {value._tag === "Text" ? (
            <RichLine className="leading-5.5" rich={value.rich} />
          ) : (
            "Untitled"
          )}
        </button>
      )}
    </div>
  );
}
