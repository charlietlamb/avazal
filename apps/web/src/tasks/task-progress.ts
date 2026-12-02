import {
  type FieldValue,
  fieldWithRole,
  type Task,
  type TaskField,
} from "@avazal/schema/tasks/tasks";
import {
  checkboxOnly,
  progressOf,
  TODO_PROGRESS_LABELS,
} from "@avazal/schema/tasks/todo-progress";
import { isTaskDone } from "@/tasks/task-done";
import { isArchived } from "@/tasks/views/list-views";

export const TASK_PROGRESS_OPTIONS = {
  open: { label: "Open", group: "todo" },
  in_progress: { label: TODO_PROGRESS_LABELS.in_progress, group: "doing" },
  blocked: { label: TODO_PROGRESS_LABELS.blocked, group: "blocked" },
} as const;

export const withProgressValue = (
  task: Task,
  value: FieldValue | undefined
): Task => {
  const progress = progressOf(value);
  if (progress !== undefined) {
    return { ...task, progress };
  }
  const { progress: _, ...open } = task;
  return open;
};

export const canShowProgress = (
  task: Task,
  fields: readonly TaskField[],
  completed?: boolean
) =>
  !isArchived(task) &&
  checkboxOnly(fields) &&
  completed !== true &&
  !isTaskDone(task, fieldWithRole(fields, "done"));

export const visibleProgress = (
  task: Task,
  fields: readonly TaskField[],
  completed?: boolean
) =>
  task.progress !== undefined && canShowProgress(task, fields, completed)
    ? task.progress
    : undefined;
