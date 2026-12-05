import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { bigint, integer, primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const erasures = ledger.table(
  "erasures",
  {
    orgId: orgId(),
    scope: text("scope").notNull(),
    key: text("key").notNull(),
    generation: integer("generation").notNull(),
    sourceId: text("source_id").notNull(),
    erasedAt: instant("erased_at").notNull(),
    seq: bigint("seq", { mode: "number" }),
  },
  (table) => [
    primaryKey({
      columns: [
        table.orgId,
        table.sourceId,
        table.scope,
        table.key,
        table.generation,
      ],
    }),
    oneOf("erasures_scope_check", table.scope, [
      "message",
      "channel",
      "source",
    ]),
  ]
);
