import { Schema } from "effect";
import { Text } from "./text";

export const Rel = Text(40).pipe(Schema.pattern(/^[a-z][a-z0-9_]*$/));
export type Rel = typeof Rel.Type;

export const RelationClass = Schema.Literal("cluster", "shared", "context");
export type RelationClass = typeof RelationClass.Type;

const classes = new Map<string, RelationClass>([
  ["fixes", "cluster"],
  ["refs", "cluster"],
  ["reply_to", "cluster"],
  ["child_of", "cluster"],
  ["merged_as", "cluster"],
  ["from", "cluster"],
  ["discusses", "cluster"],
  ["implements", "cluster"],
  ["ships", "shared"],
  ["contains", "shared"],
  ["mentions", "context"],
]);

export const relationClass = (rel: string): RelationClass =>
  classes.get(rel) ?? "context";
