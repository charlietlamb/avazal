import { Schema } from "effect";
import { Text } from "../../schema/text";

const PATH = /^\$(root)?(\.[A-Za-z0-9_-]+|\[\d+\])*$/;

export const JsonPath = Text(200).pipe(Schema.pattern(PATH));
export type JsonPath = typeof JsonPath.Type;

const Template = Text(300);

export const Mapping = Schema.Struct({
  version: Text(40),
  each: Schema.optional(JsonPath),
  slot: Schema.optional(JsonPath),
  eventKey: Schema.optional(Template),
  type: Template,
  subject: Template,
  title: Template,
  occurredAt: Schema.optional(JsonPath),
  actor: Schema.optional(Template),
  text: Schema.optional(JsonPath),
  url: Schema.optional(JsonPath),
  data: Schema.optional(JsonPath),
});
export type Mapping = typeof Mapping.Type;
