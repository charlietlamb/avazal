import { Schema } from "effect";

export const PageRead = Schema.Union(
  Schema.Struct({
    ok: Schema.Literal(true),
    auth: Schema.Unknown,
    pages: Schema.Array(Schema.Unknown),
    complete: Schema.Boolean,
  }),
  Schema.Struct({ ok: Schema.Literal(false), error: Schema.String })
);
export type PageRead = typeof PageRead.Type;
