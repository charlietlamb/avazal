import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { GitBranchIcon, GitPullRequestIcon } from "@phosphor-icons/react";
import { memo } from "react";
import { CellInput } from "@/components/tasks/cells/editors/cell-input";
import { useCellEdit } from "@/components/tasks/cells/editors/use-cell-edit";
import { TaskCheck } from "@/components/tasks/cells/task-check";
import { TitleTail } from "@/components/tasks/cells/title-tail";
import { TitleText } from "@/components/tasks/cells/title-text";
import { useTasks } from "@/components/tasks/tasks-context";
import { usePrefetchItem } from "@/tasks/api/use-prefetch-item";
import { cellKey } from "@/tasks/cells/cell-focus";
import { isTaskDone } from "@/tasks/task-done";

export const TitleCell = memo(function TitleCell({
  field,
  task,
}: {
  readonly field: TaskField;
  readonly task: Task;
}) {
  const { doneField, open } = useTasks("doneField", "open");
  const prefetch = usePrefetchItem();
  const { active, commit, initial, start } = useCellEdit(task, field);
  const done = isTaskDone(task, doneField);
  const withCheck = doneField !== undefined;
  const development = task.work?.development;
  const DevelopmentIcon =
    development?.kind === "pull" ? GitPullRequestIcon : GitBranchIcon;
  return (
    <span
      className={cn(
        "flex min-h-9 min-w-0 flex-1 gap-2.5 pr-2",
        withCheck ? "pl-3.5" : "pl-6",
        active ? "items-start bg-selected py-2.25" : "h-full items-center"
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
          onFocus={() => prefetch(task.id)}
          onPointerEnter={() => prefetch(task.id)}
          type="button"
        >
          <TitleText done={done} field={field} task={task} />
          {development && (
            <span
              className="ml-auto flex max-w-28 shrink-0 items-center gap-1 rounded-item bg-chip px-1.5 py-0.5 text-ink-muted text-xs leading-4"
              data-design="todo-development"
            >
              <DevelopmentIcon aria-hidden className="size-3 shrink-0" />
              <span className="truncate">{development.label}</span>
              <span className="sr-only"> ({development.state})</span>
            </span>
          )}
        </button>
      )}
      {active ? null : (
        <TitleTail editable={field.editable} onRename={start} task={task} />
      )}
    </span>
  );
});
