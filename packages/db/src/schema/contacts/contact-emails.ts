import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId } from "../mail/columns";
import { contact } from "./contacts";

export const contactEmail = pgTable(
  "contact_emails",
  {
    organizationId: organizationId(),
    userId: text("user_id").notNull(),
    address: text("address").notNull(),
    contactId: text("contact_id")
      .notNull()
      .references(() => contact.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({
      columns: [table.organizationId, table.userId, table.address],
    }),
    index("contact_emails_contact_idx").on(table.contactId),
    index("contact_emails_address_trgm_idx").using(
      "gin",
      table.address.op("gin_trgm_ops")
    ),
  ]
);
