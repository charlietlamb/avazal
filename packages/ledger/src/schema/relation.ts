import { Schema } from "effect";
import { Text } from "./text";

export const Rel = Text(40).pipe(Schema.pattern(/^[a-z][a-z0-9_]*$/));
export type Rel = typeof Rel.Type;

export const RelationClass = Schema.Literal("cluster", "shared", "context");
export type RelationClass = typeof RelationClass.Type;
