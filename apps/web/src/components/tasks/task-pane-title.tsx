import { EMPTY_VALUE, type Task, type TaskField } from "@avazal/schema/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { RichLine } from "@/components/tasks/rich-line";
import { TaskCheck } from "@/components/tasks/task-check";
import { useTasks } from "@/components/tasks/tasks-context";
import { TitleEditor } from "@/components/tasks/title-editor";
import { isTaskDone } from "@/tasks/task-done";

const PANE_FIELD = "pane-title";

export function TaskPaneTitle({
  field,
  task,
}: {
  readonly field: TaskField;
  readonly task: Task;
}) {
  const { doneField, editing, save, setEditing } = useTasks();
  const done = isTaskDone(task, doneField);
  const value = task.values[field.id] ?? EMPTY_VALUE;
  const renaming =
    editing?.itemId === task.id && editing.fieldId === PANE_FIELD;
  const stop = () => setEditing(null);
  return (
    <div
      className="flex shrink-0 gap-2.5 px-5 pt-4 pb-3"
      data-design="todo-pane-title"
    >
      {doneField === undefined ? null : (
        <span className="flex shrink-0 pt-0.75">
          <TaskCheck done={done} size="pane" task={task} />
        </span>
      )}
      {renaming ? (
        <TitleEditor
          onCancel={stop}
          onSave={(next) => {
            save(task.id, field.id, next);
            stop();
          }}
          place="pane"
          value={value}
        />
      ) : (
        <button
          className={cn(
            "min-w-0 flex-1 text-left font-medium text-title leading-5.5 outline-none focus-visible:underline [&_.truncate]:whitespace-normal [&_.truncate]:[overflow-wrap:anywhere]",
            done ? "text-ink-faint" : "text-ink"
          )}
          disabled={!field.editable}
          onClick={() => setEditing({ itemId: task.id, fieldId: PANE_FIELD })}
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
