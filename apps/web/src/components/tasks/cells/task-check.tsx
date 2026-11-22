import type { Task } from "@avazal/schema/tasks/tasks";
import {
  type CheckSize,
  TaskCheckbox,
} from "@/components/tasks/cells/task-checkbox";
import { useTasks } from "@/components/tasks/tasks-context";

export function TaskCheck({
  done,
  onToggle,
  size = "row",
  task,
}: {
  readonly done: boolean;
  readonly onToggle?: (() => void) | null;
  readonly size?: CheckSize;
  readonly task: Task;
}) {
  const { doneField, toggleDone } = useTasks("doneField", "toggleDone");
  return (
    <button
      aria-label={done ? "Mark not done" : "Mark done"}
      aria-pressed={done}
      className="group/check -m-1 flex shrink-0 rounded-full p-1 outline-none focus-visible:[&>span]:ring-2 focus-visible:[&>span]:ring-ring/40"
      disabled={
        onToggle === undefined
          ? doneField?.editable !== true
          : onToggle === null
      }
      onClick={() => (onToggle ? onToggle() : toggleDone(task))}
      type="button"
    >
      <TaskCheckbox checked={done} size={size} />
    </button>
  );
}
