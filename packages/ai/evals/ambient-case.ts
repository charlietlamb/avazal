import { MessageType } from "@avazal/schema/ambient/classification";
import { Schema } from "effect";

export const AmbientPlace = Schema.Literal("channel", "thread", "dm");
export type AmbientPlace = typeof AmbientPlace.Type;

const AmbientAuthor = Schema.Literal("teammate", "external", "guest", "app");

const AmbientExpectation = Schema.Struct({
  type: Schema.optional(MessageType),
  asksAction: Schema.optional(Schema.Boolean),
  incident: Schema.optional(Schema.Boolean),
  about: Schema.optional(
    Schema.Record({ key: Schema.String, value: Schema.Boolean })
  ),
});

export const AmbientCase = Schema.Struct({
  id: Schema.String,
  text: Schema.String,
  place: AmbientPlace,
  author: Schema.optionalWith(AmbientAuthor, { default: () => "teammate" }),
  shared: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  expected: AmbientExpectation,
  cleanOf: Schema.optional(Schema.String),
});
export type AmbientCase = typeof AmbientCase.Type;

export const AmbientCaseFile = Schema.Array(AmbientCase);
