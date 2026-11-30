import { Schema } from "effect";
import { withoutControl } from "../ids/prefixed-id";

const OBJECT_PREFIXES = [
  "mthr",
  "cevt",
  "doc",
  "chcv",
  "arun",
  "aart",
  "lin",
  "lst",
  "tsk",
] as const;

export const ObjectPrefix = Schema.Literal(...OBJECT_PREFIXES);
export type ObjectPrefix = typeof ObjectPrefix.Type;

export const ObjectId = Schema.TemplateLiteral(
  ObjectPrefix,
  "_",
  Schema.String
).pipe(withoutControl);
export type ObjectId = typeof ObjectId.Type;

export const isObjectId = Schema.is(ObjectId);

export const prefixOf = (id: ObjectId): ObjectPrefix =>
  id.slice(0, id.indexOf("_")) as ObjectPrefix;
