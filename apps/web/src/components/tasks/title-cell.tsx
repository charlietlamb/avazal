import type { Task, TaskField } from "@avazal/schema/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowsOutSimpleIcon } from "@phosphor-icons/react";
import { FieldCell } from "@/components/tasks/field-cell";
import { TaskCheckbox } from "@/components/tasks/task-checkbox";
import { useTasks } from "@/components/tasks/tasks-context";
import { isTaskDone } from "@/tasks/task-done";

export function TitleCell({
  field,
  openable = true,
  task,
}: {
  readonly field: TaskField;
  readonly openable?: boolean;
  readonly task: Task;
}) {
  const { doneField, open, save } = useTasks();
  const done = isTaskDone(task, doneField);
  return (
    <span className="group/title flex h-full min-w-0 flex-1 items-center">
      {doneField === undefined ? null : (
        <button
          aria-label={done ? "Mark not done" : "Mark done"}
          className="flex h-full shrink-0 items-center pl-3 outline-none focus-visible:[&>span]:ring-2 focus-visible:[&>span]:ring-ring/40"
          disabled={!doneField.editable}
          onClick={() =>
            save(task.id, doneField.id, { _tag: "Checkbox", checked: !done })
          }
          type="button"
        >
          <TaskCheckbox checked={done} />
        </button>
      )}
      <span
        className={cn(
          "flex h-full min-w-0 flex-1",
          done && "line-through [&_*]:text-ink-faint"
        )}
      >
        <FieldCell field={field} task={task} />
      </span>
      {openable ? (
        <button
          className="mr-2 flex h-5.5 shrink-0 items-center gap-1 rounded-sm bg-raised px-1.5 font-medium text-ink-secondary text-xs opacity-0 shadow-line outline-none transition-opacity focus-visible:opacity-100 group-hover/title:opacity-100"
          onClick={() => open(task.id)}
          type="button"
        >
          <ArrowsOutSimpleIcon className="size-3 text-icon" />
          Open
        </button>
      ) : null}
    </span>
  );
}
