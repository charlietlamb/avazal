import { Schema } from "effect";
import { FieldValueInput } from "./tasks";

export const FieldChange = Schema.Struct({
  before: FieldValueInput,
  after: FieldValueInput,
});
export type FieldChange = typeof FieldChange.Type;

export const ActivityActor = Schema.Struct({
  name: Schema.String,
  image: Schema.NullOr(Schema.String),
});

export const TodoActivityEntry = Schema.Struct({
  id: Schema.UUID,
  at: Schema.DateFromString,
  actor: Schema.NullOr(ActivityActor),
  fieldId: Schema.String,
  ...FieldChange.fields,
});
export type TodoActivityEntry = typeof TodoActivityEntry.Type;

export const TodoActivityPage = Schema.Struct({
  entries: Schema.Array(TodoActivityEntry),
  nextCursor: Schema.NullOr(Schema.UUID),
});
export type TodoActivityPage = typeof TodoActivityPage.Type;

export const TodoActivityQuery = Schema.Struct({
  cursor: Schema.optional(Schema.UUID),
});
