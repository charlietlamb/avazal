import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { organization } from "@avazal/accounts/tables/organizations";
import { user } from "@avazal/accounts/tables/users";
import { Strength } from "@avazal/schema/contacts/contacts";
import {
  boolean,
  index,
  integer,
  pgTable,
  real,
  text,
  unique,
} from "drizzle-orm/pg-core";
import { organizationId } from "../columns";
import { sealed } from "../crypto/columns";

export const contact = pgTable(
  "contacts",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId().references(() => organization.id, {
      onDelete: "cascade",
    }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: sealed("name"),
    company: sealed("company"),
    title: sealed("title"),
    photoUrl: sealed("photo_url"),
    internal: boolean("internal").notNull().default(false),
    lastEmailedAt: instant("last_emailed_at"),
    lastMetAt: instant("last_met_at"),
    nextMeetingAt: instant("next_meeting_at"),
    threadCount: integer("thread_count").notNull().default(0),
    typicalReplyHours: real("typical_reply_hours"),
    strength: text("strength").$type<Strength>().notNull().default("none"),
    pinned: boolean("pinned").notNull().default(false),
    hidden: boolean("hidden").notNull().default(false),
    nameOverride: sealed("name_override"),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    index("contacts_owner_idx").on(table.organizationId, table.userId),
    unique("contacts_id_org_key").on(table.id, table.organizationId),
    oneOf("contacts_strength_check", table.strength, Strength.literals),
  ]
);
