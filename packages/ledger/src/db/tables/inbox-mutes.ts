import { instant } from "@avazal/accounts/tables/columns";
import { primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const inboxMutes = ledger.table(
  "inbox_mutes",
  {
    orgId: orgId(),
    personId: text("person_id").notNull(),
    root: text("root").notNull(),
    mutedAt: instant("muted_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.personId, table.root] }),
  ]
);
