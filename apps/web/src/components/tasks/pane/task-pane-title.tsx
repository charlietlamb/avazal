import {
  EMPTY_VALUE,
  type Task,
  type TaskField,
} from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { EDITING, PANE_TILE } from "@/components/tasks/cells/cell-look";
import { CellInput } from "@/components/tasks/cells/editors/cell-input";
import { RichLine } from "@/components/tasks/cells/rich-line";
import { TaskCheck } from "@/components/tasks/cells/task-check";
import { TaskMenu } from "@/components/tasks/menus/task-menu";
import { useTasks, useTasksSelect } from "@/components/tasks/tasks-context";
import { editableText, isEdited } from "@/tasks/cells/editable-text";
import { parseValueInput } from "@/tasks/cells/value-input";
import { isTaskDone } from "@/tasks/task-done";
import { hasTodoStatus } from "@/tasks/todo-status";
import { useViewableFramed } from "@/viewables/viewable-framed";

export const PANE_TITLE = "pane-title";

const TITLE_TILE =
  "-my-0.5 -ml-1.5 min-w-0 flex-1 rounded-sm px-1.5 py-0.5 leading-5.5";

export function TaskPaneTitle({
  completion,
  field,
  task,
}: {
  readonly completion?: {
    readonly completed: boolean | undefined;
    readonly toggle: (() => void) | undefined;
  };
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
  const withCheck = useTasksSelect((state) =>
    hasTodoStatus(state.source.fields)
  );
  const framed = useViewableFramed();
  const check = (
    <TaskCheck
      done={completion?.completed ?? done}
      onToggle={task.work ? (completion?.toggle ?? null) : undefined}
      task={task}
    />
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
      {withCheck ? <span className="flex shrink-0 pt-1">{check}</span> : null}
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
      {framed && (
        <TaskMenu
          allowSlackFallback={false}
          className="size-7 shrink-0 rounded-sm hover:bg-alpha-4"
          onRename={() => setEditing({ itemId: task.id, fieldId: PANE_TITLE })}
          task={task}
        />
      )}
    </div>
  );
}
