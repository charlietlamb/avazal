import type { Task, TaskField } from "@avazal/schema/tasks/tasks";

export const isTaskDone = (task: Task, doneField: TaskField | undefined) => {
  const value = doneField === undefined ? undefined : task.values[doneField.id];
  return value?._tag === "Checkbox" && value.checked;
};
