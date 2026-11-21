import {
  EMPTY_VALUE,
  type Task,
  type TaskField,
} from "@avazal/schema/tasks/tasks";
import type { WorkItem } from "@avazal/schema/tasks/work";
import { cn } from "@avazal/ui/lib/utils";
import { CellInput } from "@/components/tasks/cells/editors/cell-input";
import { RichLine } from "@/components/tasks/cells/rich-line";
import { TaskCheck } from "@/components/tasks/cells/task-check";
import { useTasks } from "@/components/tasks/tasks-context";
import { editableText, isEdited } from "@/tasks/cells/editable-text";
import { parseValueInput } from "@/tasks/cells/value-input";
import { useTaskCompletion } from "@/tasks/api/use-task-completion";
import { isTaskDone } from "@/tasks/task-done";

export const PANE_TITLE = "pane-title";

function WorkCheck({
  done,
  task,
  work,
}: {
  readonly done: boolean;
  readonly task: Task;
  readonly work: WorkItem;
}) {
  const { completed, toggle } = useTaskCompletion(work);
  return (
    <TaskCheck
      done={completed ?? done}
      onToggle={toggle ?? null}
      size="pane"
      task={task}
    />
  );
}

export function TaskPaneTitle({
  field,
  task,
}: {
  readonly field: TaskField;
  readonly task: Task;
}) {
  const { doneField, editing, nameOf, save, setEditing } = useTasks();
  const done = isTaskDone(task, doneField);
  const check = task.work ? (
    <WorkCheck done={done} task={task} work={task.work} />
  ) : (
    <TaskCheck done={done} size="pane" task={task} />
  );
  const value = task.values[field.id] ?? EMPTY_VALUE;
  const initial = editableText(value, nameOf);
  const renaming =
    editing?.itemId === task.id && editing.fieldId === PANE_TITLE;
  return (
    <div
      className={cn(
        "flex shrink-0 gap-2.5 px-5 pt-4.5 pb-2.5",
        renaming && "bg-selected"
      )}
      data-design="todo-pane-title"
    >
      {doneField === undefined ? null : (
        <span className="flex shrink-0 pt-1">
          {check}
        </span>
      )}
      {renaming ? (
        <CellInput
          className="font-medium text-title leading-5.5"
          initial={initial}
          label="Rename item"
          onExit={(exit, raw) => {
            const next = parseValueInput("Text", raw, 0);
            if (
              exit !== "cancel" &&
              next !== null &&
              isEdited({ initial, next, raw, value })
            ) {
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
