import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { organization } from "@avazal/accounts/tables/organizations";
import { user } from "@avazal/accounts/tables/users";
import type { InteractionKind } from "@avazal/schema/contacts/contacts";
import {
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { organizationId } from "../columns";
import { lookup, sealed } from "../crypto/columns";

const INTERACTION_KINDS: Record<InteractionKind, null> = {
  EmailSent: null,
  EmailReceived: null,
  Replied: null,
  Met: null,
};

export const contactInteraction = pgTable(
  "contact_interactions",
  {
    organizationId: organizationId().references(() => organization.id, {
      onDelete: "cascade",
    }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    address: sealed("address").notNull(),
    addressLookup: lookup("address_lookup").notNull(),
    kind: text("kind").$type<InteractionKind>().notNull(),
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
    oneOf(
      "contact_interactions_kind_check",
      table.kind,
      Object.keys(INTERACTION_KINDS)
    ),
  ]
);
