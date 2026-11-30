import type { UserId } from "@avazal/schema/principal";
import type { ShareToken } from "@avazal/schema/refs/viewable-share";
import { pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "./auth/users";
import { instant, organizationId } from "./columns";

export const viewableShare = pgTable(
  "viewable_shares",
  {
    token: text("token").$type<ShareToken>().primaryKey(),
    organizationId: organizationId(),
    viewableId: text("viewable_id").notNull(),
    enabledBy: text("enabled_by")
      .$type<UserId>()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    enabledAt: instant("enabled_at").notNull(),
  },
  (table) => [
    uniqueIndex("viewable_shares_viewable_idx").on(
      table.organizationId,
      table.viewableId
    ),
  ]
);
