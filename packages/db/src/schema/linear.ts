import { instant } from "@avazal/accounts/tables/columns";
import { organization } from "@avazal/accounts/tables/organizations";
import { user } from "@avazal/accounts/tables/users";
import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import { sealed } from "./crypto/columns";

export const linearConnection = pgTable("linear_connection", {
  organizationId: text("organization_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  linearOrganizationId: text("linear_organization_id").notNull().unique(),
  name: text("name").notNull(),
  urlKey: text("url_key").notNull(),
  accessToken: sealed("access_token").notNull(),
  refreshToken: sealed("refresh_token").notNull(),
  expiresAt: instant("expires_at").notNull(),
  connectedBy: text("connected_by")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const linearDelivery = pgTable("linear_delivery", {
  id: uuid("id").primaryKey(),
  handledAt: instant("handled_at"),
});
