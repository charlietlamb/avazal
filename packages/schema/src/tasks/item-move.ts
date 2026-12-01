import { Schema } from "effect";

export const ItemMove = Schema.Literal(
  "done",
  "doing",
  "blocked",
  "reopen",
  "none"
);
export type ItemMove = typeof ItemMove.Type;
