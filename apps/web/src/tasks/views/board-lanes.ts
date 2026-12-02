import {
  fieldWithRole,
  type Task,
  type TaskField,
  type TaskView,
} from "@avazal/schema/tasks/tasks";
import { groupFieldOf, parseGroupBy } from "@/tasks/agents/agent-group";

export interface BoardLane {
  readonly key: string | null;
  readonly label: string;
  readonly tasks: readonly Task[];
}

const canLane = (field: TaskField | undefined): field is TaskField =>
  field !== undefined &&
  ((field.type._tag === "Choice" && !field.type.multi) ||
    field.type._tag === "Person" ||
    field.type._tag === "Checkbox" ||
    field.type._tag === "Agent");

const singleChoices = (fields: readonly TaskField[]) =>
  fields.filter(
    (field) => field.type._tag === "Choice" && field.type.variant !== "priority"
  );

/* A board lanes by the view's grouping when it can, else by status, a select or done, as Slack's boards do. */
export const boardFieldOf = (
  fields: readonly TaskField[],
  groupBy: string | null
): TaskField | undefined =>
  [
    groupFieldOf(fields, groupBy),
    fieldWithRole(fields, "status"),
    ...singleChoices(fields),
    fieldWithRole(fields, "done"),
  ].find(canLane);

export const boardView = (
  view: TaskView,
  field: TaskField | undefined
): TaskView =>
  field === undefined || parseGroupBy(view.groupBy).fieldId === field.id
    ? view
    : { ...view, groupBy: field.id, collapsed: [] };

/* Every option of a select gets a lane, empty or not, in the option order. */
export const boardLanes = (
  groups: readonly BoardLane[],
  field: TaskField | undefined
): readonly BoardLane[] => {
  if (field?.type._tag !== "Choice") {
    return groups;
  }
  const byKey = new Map(groups.map((group) => [group.key, group]));
  const optionIds = new Set(field.type.options.map((option) => option.id));
  return [
    ...field.type.options.map(
      (option) =>
        byKey.get(option.id) ?? {
          key: option.id,
          label: option.label,
          tasks: [],
        }
    ),
    ...groups.filter(
      (group) => group.key === null || !optionIds.has(group.key)
    ),
  ];
};
