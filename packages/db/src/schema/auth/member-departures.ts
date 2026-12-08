import { instant } from "@avazal/accounts/tables/columns";
import { organization } from "@avazal/accounts/tables/organizations";
import { user } from "@avazal/accounts/tables/users";
import { pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId } from "../columns";

export const memberDeparture = pgTable(
  "member_departures",
  {
    organizationId: organizationId().references(() => organization.id, {
      onDelete: "cascade",
    }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    departedAt: instant("departed_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.organizationId, table.userId] })]
);
