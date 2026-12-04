import { instant } from "@avazal/accounts/tables/columns";
import { index, primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const dedupe = ledger.table(
  "dedupe",
  {
    orgId: orgId(),
    sourceId: text("source_id").notNull(),
    key: text("key").notNull(),
    seenAt: instant("seen_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.sourceId, table.key] }),
    index("dedupe_seen_idx").on(table.seenAt),
  ]
);
