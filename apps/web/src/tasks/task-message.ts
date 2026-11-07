import type { Task, TaskField, TaskRef } from "@avazal/schema/tasks/tasks";

export const messageOf = (
  task: Task,
  fields: readonly TaskField[]
): TaskRef | null => {
  for (const field of fields) {
    const value = task.values[field.id];
    const ref =
      field.type._tag === "Ref" && value?._tag === "Refs"
        ? value.refs.find((entry) => entry.kind === "message")
        : undefined;
    if (ref !== undefined) {
      return ref;
    }
  }
  return null;
};
