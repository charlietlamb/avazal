import type { ChoiceGroup } from "@avazal/contracts/tasks/choice-group";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { agentRunning } from "@avazal/schema/tasks/agent-claim";
import {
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

const IN_PROGRESS: TodoStatus = { group: "doing", label: "In progress" };

const running = (task: Task) =>
  Object.values(task.values).some(
    (value) => value._tag === "Agent" && agentRunning(value.claim)
  );

const openStatus = (task: Task, done: boolean) =>
  !done && running(task) ? IN_PROGRESS : completionStatus(done);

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
    return openStatus(task, completed);
  }
  const doneField = fieldWithRole(fields, "done");
  return doneField === undefined
    ? null
    : openStatus(task, isTaskDone(task, doneField));
};
