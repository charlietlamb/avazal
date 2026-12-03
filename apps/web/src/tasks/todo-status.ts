import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import {
  type ChoiceGroup,
  fieldWithRole,
  optionsOf,
  type Task,
  type TaskField,
} from "@avazal/schema/tasks/tasks";
import { isTaskDone } from "@/tasks/task-done";

interface TodoStatus {
  readonly group: ChoiceGroup;
  readonly label: string;
}

export const completionStatus = (done: boolean): TodoStatus =>
  done ? { group: "done", label: "Done" } : { group: "todo", label: "Open" };

export const referenceStatus = (summary: ObjectSummary): TodoStatus | null =>
  summary._tag === "List" &&
  summary.item !== null &&
  summary.itemDone !== undefined
    ? completionStatus(summary.itemDone)
    : null;

export const hasTodoStatus = (fields: readonly TaskField[]) =>
  fields.some((field) => field.role === "status" || field.role === "done");

export const taskStatus = (
  task: Task,
  fields: readonly TaskField[],
  completed?: boolean
): TodoStatus | null => {
  const statusField = fieldWithRole(fields, "status");
  if (statusField !== undefined) {
    const value = task.values[statusField.id];
    if (value?._tag === "Choices" && value.ids.length > 0) {
      const [first] = value.ids;
      const selected = value.ids.length > 1 ? new Set(value.ids) : null;
      const option = optionsOf(statusField).find(({ id }) =>
        selected === null ? id === first : selected.has(id)
      );
      if (option !== undefined) {
        return { group: option.group ?? "todo", label: option.label };
      }
    }
  }
  if (completed !== undefined) {
    return completionStatus(completed);
  }
  const doneField = fieldWithRole(fields, "done");
  return doneField === undefined
    ? null
    : completionStatus(isTaskDone(task, doneField));
};
