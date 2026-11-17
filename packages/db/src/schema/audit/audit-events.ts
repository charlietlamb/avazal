import type { AuditActor, AuditEvent } from "@avazal/schema/audit/audit-event";
import { sql } from "drizzle-orm";
import { index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const auditEvents = pgTable(
  "audit_events",
  {
    id: text("id").primaryKey().default(sql`gen_random_uuid()::text`),
    organizationId: text("organization_id").notNull(),
    at: timestamp("at", { withTimezone: true, mode: "date", precision: 3 })
      .notNull()
      .defaultNow(),
    actor: jsonb("actor").$type<typeof AuditActor.Type>().notNull(),
    kind: text("kind").notNull(),
    event: jsonb("event").$type<typeof AuditEvent.Type>().notNull(),
  },
  (table) => [
    index("audit_events_organization_at_id_idx").on(
      table.organizationId,
      table.at.desc(),
      table.id.desc()
    ),
  ]
);
