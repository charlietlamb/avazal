import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { lookup, sealed } from "../crypto/columns";
import { organizationId } from "../mail/columns";
import { contact } from "./contacts";

export const contactEmail = pgTable(
  "contact_emails",
  {
    organizationId: organizationId(),
    userId: text("user_id").notNull(),
    address: sealed("address").notNull(),
    addressLookup: lookup("address_lookup").notNull(),
    contactId: text("contact_id")
      .notNull()
      .references(() => contact.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({
      columns: [table.organizationId, table.userId, table.addressLookup],
    }),
    index("contact_emails_contact_idx").on(table.contactId),
  ]
);
