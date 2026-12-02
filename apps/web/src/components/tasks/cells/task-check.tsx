import type { Task } from "@avazal/schema/tasks/tasks";
import { HoverTickGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import { TaskProgressIcon } from "@/components/tasks/cells/task-progress-icon";
import { useTasks, useTasksSelect } from "@/components/tasks/tasks-context";
import { TASK_PROGRESS_OPTIONS, visibleProgress } from "@/tasks/task-progress";
import { taskStatus } from "@/tasks/todo-status";

export function TaskCheck({
  done,
  onToggle,
  task,
}: {
  readonly done: boolean;
  readonly onToggle?: (() => void) | null;
  readonly task: Task;
}) {
  const { doneField, toggleDone } = useTasks("doneField", "toggleDone");
  const fields = useTasksSelect((state) => state.source.fields);
  const progressEditable = useTasksSelect(
    (state) => state.source.progressEditable
  );
  if (doneField === undefined) {
    const native = taskStatus(task, fields);
    return native === null ? (
      <span className="size-3.5 shrink-0" />
    ) : (
      <TodoStatusIcon label={native.label} status={native.group} />
    );
  }
  const progress = visibleProgress(task, fields, done);
  const status =
    progress === undefined
      ? taskStatus(task, fields, done)
      : TASK_PROGRESS_OPTIONS[progress];
  const statusLabel =
    status?.group === "done" && progressEditable ? "Completed" : status?.label;
  return (
    <button
      aria-description={statusLabel}
      aria-label={done ? "Mark not done" : "Mark done"}
      aria-pressed={done}
      className="group/check -m-1 flex shrink-0 rounded-full p-1 outline-none focus-visible:[&>span]:ring-2 focus-visible:[&>span]:ring-ring/40"
      disabled={
        onToggle === undefined ? !doneField.editable : onToggle === null
      }
      onClick={() => (onToggle ? onToggle() : toggleDone(task))}
      title={progress === undefined ? undefined : statusLabel}
      type="button"
    >
      <span className="relative flex size-3.5 shrink-0 items-center justify-center rounded-full">
        {status && (
          <TaskProgressIcon
            className={
              progress === undefined
                ? undefined
                : "group-enabled/check:group-hover/check:invisible"
            }
            status={status.group}
          />
        )}
        {!done && (status?.group === "todo" || progress !== undefined) && (
          <HoverTickGlyph className="absolute hidden text-ink-faint group-enabled/check:group-hover/check:block" />
        )}
      </span>
    </button>
  );
}
