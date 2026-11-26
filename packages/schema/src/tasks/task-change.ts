import { Schema } from "effect";

export const TaskChange = Schema.Literal(
  "assigned",
  "status",
  "completed",
  "commented",
  "edited"
);
export type TaskChange = typeof TaskChange.Type;
