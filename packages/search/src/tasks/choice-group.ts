import { Schema } from "effect";

export const ChoiceGroup = Schema.Literal(
  "backlog",
  "todo",
  "doing",
  "done",
  "canceled"
);
export type ChoiceGroup = typeof ChoiceGroup.Type;
