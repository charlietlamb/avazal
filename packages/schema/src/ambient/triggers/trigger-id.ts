import { Schema } from "effect";

export const TriggerId = Schema.TemplateLiteral("trg_", Schema.String)
  .pipe(Schema.brand("TriggerId"))
  .annotations({ identifier: "TriggerId" });
export type TriggerId = typeof TriggerId.Type;
