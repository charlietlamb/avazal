import {
  EMPTY_VALUE,
  type FieldValue,
  fieldWithRole,
  type Task,
  type TaskField,
} from "@avazal/schema/tasks/tasks";
import { isTaskDone } from "@/tasks/task-done";
import { isArchived } from "@/tasks/views/list-views";

export type TaskProgress = NonNullable<Task["progress"]>;

export const TASK_PROGRESS_FIELD = "avazal:progress";

export const TASK_PROGRESS_OPTIONS = {
  open: { label: "Open", group: "todo" },
  in_progress: { label: "In progress", group: "doing" },
  blocked: { label: "Blocked", group: "backlog" },
} as const;

export const progressValue = (
  progress: TaskProgress | undefined
): FieldValue =>
  progress === undefined ? EMPTY_VALUE : { _tag: "Choices", ids: [progress] };

export const withProgressValue = (
  task: Task,
  value: FieldValue | undefined
): Task => {
  const id =
    value?._tag === "Choices" && value.ids.length === 1
      ? value.ids[0]
      : undefined;
  if (id === "in_progress" || id === "blocked") {
    return { ...task, progress: id };
  }
  const { progress: _, ...open } = task;
  return open;
};

export const canShowProgress = (
  task: Task,
  fields: readonly TaskField[],
  completed?: boolean
) => {
  const done = fieldWithRole(fields, "done");
  return (
    done?.type._tag === "Checkbox" &&
    fieldWithRole(fields, "status") === undefined &&
    !isArchived(task) &&
    !(completed ?? isTaskDone(task, done))
  );
};

export const visibleProgress = (
  task: Task,
  fields: readonly TaskField[],
  completed?: boolean
) => (canShowProgress(task, fields, completed) ? task.progress : undefined);
