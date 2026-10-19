import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const organization = pgTable(
  "organization",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    logo: text("logo"),
    metadata: text("metadata"),
    autoJoinDomain: text("auto_join_domain"),
    createdAt: timestamp("created_at").notNull(),
  },
  (table) => [
    index("organization_name_idx").on(table.name),
    uniqueIndex("organization_slug_idx").on(table.slug),
    uniqueIndex("organization_auto_join_domain_idx").on(table.autoJoinDomain),
  ]
);
