import {
  EMPTY_VALUE,
  type Task,
  type TaskField,
} from "@avazal/schema/tasks/tasks";
import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { CommentCount } from "@/components/tasks/cells/comment-count";
import { FieldView } from "@/components/tasks/cells/field-view";
import { useTasks, useTasksSelect } from "@/components/tasks/tasks-context";
import { usePrefetchItem } from "@/tasks/api/use-prefetch-item";
import { keysOf } from "@/tasks/filters/field-keys";
import { isTaskDone } from "@/tasks/task-done";
import { TASK_PROGRESS_OPTIONS, visibleProgress } from "@/tasks/task-progress";

const META_ROLES = ["assignee", "due"] as const;

export function BoardCard({
  dragging,
  fields,
  task,
  ...drag
}: Omit<ComponentProps<"button">, "children"> & {
  readonly dragging: boolean;
  readonly fields: readonly TaskField[];
  readonly task: Task;
}) {
  const { doneField, nameOf, open, today } = useTasks(
    "doneField",
    "nameOf",
    "open",
    "today"
  );
  const selected = useTasksSelect((tasks) => tasks.selected === task.id);
  const sourceFields = useTasksSelect((tasks) => tasks.source.fields);
  const prefetch = usePrefetchItem(task);
  const done = isTaskDone(task, doneField);
  const context = { done, faint: done, place: "list" as const, today };
  const titleField = fields.find((field) => field.role === "title");
  const title =
    titleField === undefined
      ? undefined
      : keysOf(task.values[titleField.id], titleField, nameOf)[0]?.label;
  const valuedWhere = (matches: (field: TaskField) => boolean) =>
    fields.filter(
      (field) =>
        matches(field) &&
        (task.values[field.id] ?? EMPTY_VALUE)._tag !== "Empty"
    );
  const valued = (role: TaskField["role"]) =>
    valuedWhere((field) => field.role === role);
  const meta = (field: TaskField) => (
    <FieldView
      context={context}
      field={field}
      key={field.id}
      value={task.values[field.id]}
    />
  );
  const lead = [
    ...META_ROLES.flatMap(valued),
    ...valuedWhere((field) => field.type._tag === "Agent"),
  ];
  const priority = valued("priority");
  const comments = task.comments ?? 0;
  const progress = visibleProgress(task, sourceFields, done);
  const status =
    progress === undefined ? null : TASK_PROGRESS_OPTIONS[progress];
  const hasMeta =
    status !== null || lead.length + priority.length + comments > 0;
  return (
    <button
      {...drag}
      className={cn(
        "flex w-full flex-col gap-2.5 rounded-lg bg-alpha-4 px-3 py-2.5 text-left shadow-card outline-none transition-colors hover:bg-alpha-8 focus-visible:inset-ring focus-visible:inset-ring-ink-muted",
        selected && "bg-selected hover:bg-selected",
        dragging && "opacity-40"
      )}
      data-design="board-card"
      data-done={done ? "" : undefined}
      data-row={task.id}
      onClick={() => open(task.id)}
      type="button"
      {...prefetch}
    >
      <span
        className={cn(
          "line-clamp-3 text-label leading-4.5",
          done ? "text-ink-faint" : "text-ink"
        )}
      >
        {title ?? <span className="text-ink-subtle">Untitled</span>}
      </span>
      {hasMeta ? (
        <span className="flex min-h-4.5 items-center gap-2">
          {status ? (
            <span
              className="flex shrink-0 items-center gap-1.5 text-ink-secondary text-xs"
              data-design="board-progress"
            >
              <TodoStatusIcon status={status.group} />
              {status.label}
            </span>
          ) : null}
          {lead.map(meta)}
          <span className="flex-1" />
          {comments > 0 ? <CommentCount count={comments} /> : null}
          {priority.map(meta)}
        </span>
      ) : null}
    </button>
  );
}
