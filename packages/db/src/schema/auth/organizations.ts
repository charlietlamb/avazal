import {
  boolean,
  index,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { instant } from "../columns";

export const organization = pgTable(
  "organization",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    logo: text("logo"),
    metadata: text("metadata"),
    autoJoinDomain: text("auto_join_domain"),
    automaticWorkCompletion: boolean("automatic_work_completion")
      .notNull()
      .default(false),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    index("organization_name_idx").on(table.name),
    uniqueIndex("organization_slug_idx").on(table.slug),
    uniqueIndex("organization_auto_join_domain_idx").on(table.autoJoinDomain),
  ]
);
