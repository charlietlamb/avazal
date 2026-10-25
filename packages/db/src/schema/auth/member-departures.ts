import { pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { instant } from "../columns";
import { organization } from "./organizations";
import { user } from "./users";

export const memberDeparture = pgTable(
  "member_departures",
  {
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    departedAt: instant("departed_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.organizationId, table.userId] })]
);
