import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { bytea } from "@avazal/db-client/columns";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  jsonb,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { cursorColumns, orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const triggers = ledger.table(
  "triggers",
  {
    orgId: orgId(),
    id: text("id").notNull(),
    ownerId: text("owner_id").notNull(),
    scope: text("scope").notNull().default("personal"),
    spec: bytea("spec").notNull(),
    types: text("types").array().notNull(),
    enabled: boolean("enabled").notNull(),
    enabledAt: instant("enabled_at"),
    eventArmedSeq: bigint("event_armed_seq", { mode: "number" })
      .notNull()
      .default(0),
    legacyArmedSeq: bigint("legacy_armed_seq", { mode: "number" })
      .notNull()
      .default(0),
    broken: text("broken").array().notNull().default(sql`'{}'::text[]`),
    postIn: jsonb("post_in"),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.id] }),
    index("triggers_owner_idx").on(table.orgId, table.ownerId),
    oneOf("triggers_scope_check", table.scope, ["personal", "organization"]),
    index("triggers_enabled_idx").on(table.orgId).where(sql`${table.enabled}`),
  ]
);

export const triggerCursors = ledger.table("trigger_cursors", cursorColumns());

export const eventTriggerCursors = ledger.table(
  "event_trigger_cursors",
  cursorColumns()
);
