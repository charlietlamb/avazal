import {
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { user } from "../auth/users";
import { lookup, sealed } from "../crypto/columns";
import { instant, organizationId } from "../mail/columns";

export const contactInteraction = pgTable(
  "contact_interactions",
  {
    organizationId: organizationId(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    address: sealed("address").notNull(),
    addressLookup: lookup("address_lookup").notNull(),
    kind: text("kind").notNull(),
    sourceId: text("source_id").notNull(),
    threadId: text("thread_id"),
    at: instant("at").notNull(),
    latencyMinutes: integer("latency_minutes"),
    displayName: sealed("display_name"),
    bulk: boolean("bulk").notNull().default(false),
  },
  (table) => [
    primaryKey({
      columns: [
        table.organizationId,
        table.userId,
        table.sourceId,
        table.kind,
        table.addressLookup,
      ],
    }),
    index("contact_interactions_address_idx").on(
      table.organizationId,
      table.userId,
      table.addressLookup
    ),
  ]
);
