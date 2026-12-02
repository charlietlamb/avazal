import type { TaskField } from "@avazal/schema/tasks/tasks";
import type { FieldKey } from "@/tasks/filters/field-keys";

export const GROUP_LEVELS = ["captain", "harness", "project", "state"] as const;

export type GroupLevel = (typeof GROUP_LEVELS)[number];

const LEVEL_LABELS: Readonly<Record<GroupLevel, string>> = {
  captain: "Captain",
  harness: "Harness",
  project: "Project",
  state: "State",
};

const LEVEL_PREFIX: Readonly<Record<GroupLevel, string>> = {
  captain: "agent",
  harness: "harness",
  project: "project",
  state: "state",
};

const isLevel = (value: string): value is GroupLevel =>
  GROUP_LEVELS.some((level) => level === value);

export const groupByLevel = (fieldId: string, level: GroupLevel) =>
  `${fieldId}/${level}`;

export const parseGroupBy = (groupBy: string | null) => {
  const cut = groupBy?.lastIndexOf("/") ?? -1;
  const level = groupBy?.slice(cut + 1) ?? "";
  return groupBy !== null && cut > 0 && isLevel(level)
    ? { fieldId: groupBy.slice(0, cut), level }
    : { fieldId: groupBy, level: null };
};

export const groupFieldOf = (
  fields: readonly TaskField[],
  groupBy: string | null
) => {
  const { fieldId } = parseGroupBy(groupBy);
  return fields.find((field) => field.id === fieldId);
};

export const groupKeyOf = (
  keys: readonly FieldKey[],
  groupBy: string | null
) => {
  const { level } = parseGroupBy(groupBy);
  if (level === null) {
    return keys[0];
  }
  return keys.find((key) => key.id.startsWith(`${LEVEL_PREFIX[level]}:`));
};

export const noGroupLabel = (field: TaskField, groupBy: string | null) => {
  const word =
    parseGroupBy(groupBy).level === "project" ? "project" : field.name;
  return `No ${word.toLowerCase()}`;
};

export const groupingLabel = (field: TaskField, groupBy: string | null) => {
  const { level } = parseGroupBy(groupBy);
  return level === null ? field.name : `${field.name} · ${LEVEL_LABELS[level]}`;
};
