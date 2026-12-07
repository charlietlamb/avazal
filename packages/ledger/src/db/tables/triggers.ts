import { instant } from "@avazal/accounts/tables/columns";
import { bytea } from "@avazal/db-client/columns";
import { sql } from "drizzle-orm";
import { boolean, index, primaryKey, text } from "drizzle-orm/pg-core";
import { cursorColumns, orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const triggers = ledger.table(
  "triggers",
  {
    orgId: orgId(),
    id: text("id").notNull(),
    ownerId: text("owner_id").notNull(),
    spec: bytea("spec").notNull(),
    types: text("types").array().notNull(),
    enabled: boolean("enabled").notNull(),
    enabledAt: instant("enabled_at"),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.id] }),
    index("triggers_owner_idx").on(table.orgId, table.ownerId),
    index("triggers_enabled_idx").on(table.orgId).where(sql`${table.enabled}`),
  ]
);

export const triggerCursors = ledger.table("trigger_cursors", cursorColumns());
