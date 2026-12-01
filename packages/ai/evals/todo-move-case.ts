import { ItemMove } from "@avazal/schema/tasks/item-move";
import { Schema } from "effect";
import { AmbientPlace } from "./ambient-case";

export const TodoExpect = Schema.Union(ItemMove, Schema.Literal("unrelated"));
export type TodoExpect = typeof TodoExpect.Type;

const CaseTodo = Schema.Struct({
  title: Schema.String,
  done: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  expect: Schema.optionalWith(TodoExpect, { default: () => "unrelated" }),
});

export const TodoMoveCase = Schema.Struct({
  id: Schema.String,
  text: Schema.String,
  place: Schema.optionalWith(AmbientPlace, { default: () => "channel" }),
  todos: Schema.NonEmptyArray(CaseTodo),
});
export type TodoMoveCase = typeof TodoMoveCase.Type;

export const TodoMoveCaseFile = Schema.Array(TodoMoveCase);
