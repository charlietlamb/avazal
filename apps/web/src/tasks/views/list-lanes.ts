import type { TaskField } from "@avazal/schema/tasks/tasks";

interface ListLane {
  readonly field: TaskField;
  readonly width: number;
}

export interface ListLanes {
  readonly lead: ListLane | null;
  readonly trail: readonly ListLane[];
}

const PRIORITY_WIDTH = 30;

const trailOf = (field: TaskField): ListLane | null => {
  if (field.type._tag === "Ref") {
    return { field, width: 152 };
  }
  if (field.type._tag === "Agent") {
    return { field, width: 64 };
  }
  if (field.role === "due") {
    return { field, width: 72 };
  }
  return field.role === "assignee" ? { field, width: 34 } : null;
};

export const listLanes = (fields: readonly TaskField[]): ListLanes => {
  const priority = fields.find((field) => field.role === "priority");
  return {
    lead:
      priority === undefined
        ? null
        : { field: priority, width: PRIORITY_WIDTH },
    trail: fields.flatMap((field) => {
      const lane = trailOf(field);
      return lane === null ? [] : [lane];
    }),
  };
};
