import { Schema } from "effect";

export const GrantId = Schema.TemplateLiteral("grt_", Schema.String);
export type GrantId = typeof GrantId.Type;

export const AccessEventId = Schema.TemplateLiteral("aev_", Schema.String);
export type AccessEventId = typeof AccessEventId.Type;
