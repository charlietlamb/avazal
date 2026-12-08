import { TriggerEvent } from "@avazal/ledger/schema/trigger";
import { Schema } from "effect";

export const LedgerCatalogReply = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({
      ...TriggerEvent.fields,
      provider: Schema.optional(TriggerEvent.fields.provider),
    })
  ),
  semanticConditions: Schema.optional(Schema.Boolean),
});
