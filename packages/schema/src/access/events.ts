import { Schema } from "effect";

export const AccessAction = Schema.Literal("granted", "revoked", "viewed");
export type AccessAction = typeof AccessAction.Type;
