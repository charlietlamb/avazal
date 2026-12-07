import { Schema } from "effect";

export const SourceKind = Schema.Literal("generic", "github", "slack", "gmail");
export type SourceKind = typeof SourceKind.Type;

export const decodeSourceKind = Schema.decodeUnknownSync(SourceKind);
