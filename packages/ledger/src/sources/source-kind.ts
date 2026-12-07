import { Schema } from "effect";

export const SourceKind = Schema.Literal("generic", "github", "slack");
export type SourceKind = typeof SourceKind.Type;

export const IntakeKind = Schema.Literal(...SourceKind.literals, "gmail");
export type IntakeKind = typeof IntakeKind.Type;

export const decodeSourceKind = Schema.decodeUnknownSync(SourceKind);
