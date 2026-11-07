import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { CellInput } from "@/components/tasks/cells/editors/cell-input";
import { useCellEdit } from "@/components/tasks/cells/editors/use-cell-edit";
import { TaskCheck } from "@/components/tasks/cells/task-check";
import { TitleTail } from "@/components/tasks/cells/title-tail";
import { TitleText } from "@/components/tasks/cells/title-text";
import { useTasks } from "@/components/tasks/tasks-context";
import { cellKey } from "@/tasks/cells/cell-focus";
import { isTaskDone } from "@/tasks/task-done";

export function TitleCell({
  field,
  task,
}: {
  readonly field: TaskField;
  readonly task: Task;
}) {
  const { doneField, open } = useTasks();
  const { active, commit, initial, start } = useCellEdit(task, field);
  const done = isTaskDone(task, doneField);
  const withCheck = doneField !== undefined;
  return (
    <span
      className={cn(
        "flex min-h-8 min-w-0 flex-1 gap-2.5 pr-2",
        withCheck ? "pl-3.5" : "pl-6",
        active ? "items-start bg-selected py-1.75" : "h-full items-center"
      )}
      data-design="todo-title"
    >
      {withCheck ? (
        <span className={cn("flex", active && "pt-0.5")}>
          <TaskCheck done={done} task={task} />
        </span>
      ) : null}
      {active ? (
        <CellInput
          initial={initial}
          label="Rename item"
          onExit={commit("Text")}
          wrap
        />
      ) : (
        <button
          className="flex h-full min-w-0 flex-1 items-center gap-1.25 text-left text-label leading-4.5 outline-none focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
          data-cell={cellKey(task.id, field.id)}
          onClick={() => open(task.id)}
          type="button"
        >
          <TitleText done={done} field={field} task={task} />
        </button>
      )}
      {active ? null : (
        <TitleTail editable={field.editable} onRename={start} task={task} />
      )}
    </span>
  );
}
