import type { TaskField } from "@avazal/schema/tasks/tasks";

const ROLE_KEYS: ReadonlySet<string> = new Set(["assignee", "due", "priority"]);

export const laneKey = (field: TaskField) => {
  if (field.role !== null && ROLE_KEYS.has(field.role)) {
    return field.role;
  }
  return field.type._tag === "Ref" ? "message" : "cell";
};
