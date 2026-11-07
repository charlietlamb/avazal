import type { TaskSource } from "@avazal/schema/tasks/tasks";
import { PriorityBars } from "@/components/tasks/priority-bars";
import { priorityLevel } from "@/tasks/priority-level";

export const groupLead = (
  source: TaskSource,
  groupBy: string | null,
  key: string | null
) => {
  const field = source.fields.find((entry) => entry.id === groupBy);
  if (
    key === null ||
    field?.type._tag !== "Choice" ||
    field.type.variant !== "priority"
  ) {
    return null;
  }
  return <PriorityBars level={priorityLevel(field.type, key)} />;
};
