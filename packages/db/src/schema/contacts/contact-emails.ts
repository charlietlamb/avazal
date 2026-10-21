import { pgTable, primaryKey, text } from "drizzle-orm/pg-core";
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
  ]
);
