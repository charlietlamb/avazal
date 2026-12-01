import type {
  FieldKind,
  SortDirection,
  TaskField,
  TaskSort,
} from "@avazal/schema/tasks/tasks";

const ALPHABETICAL = ["A to Z", "Z to A"] as const;
const ORDERED = ["ascending", "descending"] as const;

const SORT_WORDS: Readonly<Record<FieldKind, readonly [string, string]>> = {
  Date: ["soonest first", "latest first"],
  Number: ["lowest first", "highest first"],
  Text: ALPHABETICAL,
  Person: ALPHABETICAL,
  Choice: ORDERED,
  Checkbox: ORDERED,
  Rating: ORDERED,
  Vote: ORDERED,
  Link: ORDERED,
  Contact: ORDERED,
  Ref: ORDERED,
  Agent: ORDERED,
  Unknown: ORDERED,
};

export const sortWords = (field: TaskField, direction: SortDirection) => {
  const [up, down] = SORT_WORDS[field.type._tag];
  return direction === "asc" ? up : down;
};

export const sortLabel = (field: TaskField, sort: TaskSort) =>
  `${field.name}, ${sortWords(field, sort.direction)}`;
