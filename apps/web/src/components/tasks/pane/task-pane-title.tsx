import {
  EMPTY_VALUE,
  type Task,
  type TaskField,
} from "@avazal/schema/tasks/tasks";
import type { WorkItem } from "@avazal/schema/tasks/work";
import { cn } from "@avazal/ui/lib/utils";
import { EDITING, PANE_TILE } from "@/components/tasks/cells/cell-look";
import { CellInput } from "@/components/tasks/cells/editors/cell-input";
import { RichLine } from "@/components/tasks/cells/rich-line";
import { TaskCheck } from "@/components/tasks/cells/task-check";
import { useTasks } from "@/components/tasks/tasks-context";
import { useTaskCompletion } from "@/tasks/api/use-task-completion";
import { editableText, isEdited } from "@/tasks/cells/editable-text";
import { parseValueInput } from "@/tasks/cells/value-input";
import { isTaskDone } from "@/tasks/task-done";

export const PANE_TITLE = "pane-title";

const TITLE_TILE =
  "-my-0.5 -ml-1.5 min-w-0 flex-1 rounded-sm px-1.5 py-0.5 leading-5.5";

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
  const { doneField, editing, nameOf, save, setEditing } = useTasks(
    "doneField",
    "editing",
    "nameOf",
    "save",
    "setEditing"
  );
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
      className="flex shrink-0 gap-2.5 px-5 pt-4.5 pb-2.5"
      data-design="todo-pane-title"
    >
      {doneField === undefined ? null : (
        <span className="flex shrink-0 pt-1">{check}</span>
      )}
      {renaming ? (
        <CellInput
          className={cn(TITLE_TILE, EDITING, "font-medium text-title")}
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
            TITLE_TILE,
            PANE_TILE,
            "text-left font-medium text-title [&_.truncate]:whitespace-normal [&_.truncate]:[overflow-wrap:anywhere]",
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
