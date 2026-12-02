import { Schema } from "effect";
import {
  EMPTY_VALUE,
  type FieldValue,
  fieldWithRole,
  type TaskField,
  TodoProgress,
} from "./tasks";

export const TODO_PROGRESS_FIELD = "avazal:progress";

export const TODO_PROGRESS_LABELS: Record<TodoProgress, string> = {
  in_progress: "In progress",
  blocked: "Blocked",
};

export const checkboxOnly = (fields: readonly TaskField[]) =>
  fieldWithRole(fields, "status") === undefined &&
  fieldWithRole(fields, "done")?.type._tag === "Checkbox";

const isProgress = Schema.is(TodoProgress);

export const progressOf = (value: FieldValue | undefined) =>
  value?._tag === "Choices" &&
  value.ids.length === 1 &&
  isProgress(value.ids[0])
    ? value.ids[0]
    : undefined;

export const progressValue = (
  progress: TodoProgress | undefined
): FieldValue =>
  progress === undefined ? EMPTY_VALUE : { _tag: "Choices", ids: [progress] };
