import { Schema } from "effect";

export const AskKind = Schema.Literal("reply", "decide");
export type AskKind = typeof AskKind.Type;

export const AskReason = Schema.Literal("mention", "thread", "review");
export type AskReason = typeof AskReason.Type;
