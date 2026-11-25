import type {
  SortDirection,
  TaskField,
  TaskSort,
} from "@avazal/schema/tasks/tasks";

const SORT_WORDS: Partial<
  Record<TaskField["type"]["_tag"], readonly [string, string]>
> = {
  Date: ["soonest first", "latest first"],
  Number: ["lowest first", "highest first"],
  Text: ["A to Z", "Z to A"],
  Person: ["A to Z", "Z to A"],
};

export const sortWords = (field: TaskField, direction: SortDirection) => {
  const [up, down] = SORT_WORDS[field.type._tag] ?? ["ascending", "descending"];
  return direction === "asc" ? up : down;
};

export const sortLabel = (field: TaskField, sort: TaskSort) =>
  `${field.name}, ${sortWords(field, sort.direction)}`;
