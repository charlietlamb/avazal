import { boolean, jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organization } from "../auth/organizations";
import { instant } from "../columns";

export const mailSendingDomain = pgTable(
  "mail_sending_domains",
  {
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    domain: text("domain").notNull(),
    checks: jsonb("checks").notNull(),
    postmaster: jsonb("postmaster"),
    checkedAt: instant("checked_at").notNull(),
    firstCheckedAt: instant("first_checked_at").notNull(),
    warmUp: boolean("warm_up").notNull().default(false),
  },
  (table) => [primaryKey({ columns: [table.organizationId, table.domain] })]
);
