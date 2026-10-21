import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  pgTable,
  real,
  text,
} from "drizzle-orm/pg-core";
import { organization } from "../auth/organizations";
import { user } from "../auth/users";
import { instant, organizationId } from "../mail/columns";

export const contactDisplayName = (table: {
  readonly name: AnyPgColumn;
  readonly nameOverride: AnyPgColumn;
}) => sql`coalesce(${table.nameOverride}, ${table.name})`;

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
    name: text("name"),
    company: text("company"),
    title: text("title"),
    photoUrl: text("photo_url"),
    internal: boolean("internal").notNull().default(false),
    firstSeenAt: instant("first_seen_at"),
    lastEmailedAt: instant("last_emailed_at"),
    lastMetAt: instant("last_met_at"),
    nextMeetingAt: instant("next_meeting_at"),
    threadCount: integer("thread_count").notNull().default(0),
    typicalReplyHours: real("typical_reply_hours"),
    strength: text("strength").notNull().default("none"),
    pinned: boolean("pinned").notNull().default(false),
    hidden: boolean("hidden").notNull().default(false),
    nameOverride: text("name_override"),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    index("contacts_owner_idx").on(table.organizationId, table.userId),
    index("contacts_name_trgm_idx").using(
      "gin",
      sql`${contactDisplayName(table)} gin_trgm_ops`
    ),
  ]
);
