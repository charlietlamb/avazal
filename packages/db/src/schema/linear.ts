import { instant } from "@avazal/accounts/tables/columns";
import { organization } from "@avazal/accounts/tables/organizations";
import { session } from "@avazal/accounts/tables/sessions";
import { user } from "@avazal/accounts/tables/users";
import { index, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { sealed } from "./crypto/columns";

export const linearConnectIntent = pgTable("linear_connect_intent", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: text("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  sessionId: text("session_id")
    .notNull()
    .references(() => session.id, { onDelete: "cascade" }),
  expiresAt: instant("expires_at").notNull(),
});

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
  connectedAt: instant("connected_at").notNull(),
});

export const linearDelivery = pgTable(
  "linear_delivery",
  {
    id: uuid("id").primaryKey(),
    linearOrganizationId: text("linear_organization_id").notNull(),
    type: text("type").notNull(),
    action: text("action").notNull(),
    entityId: text("entity_id"),
    issueId: text("issue_id"),
    receivedAt: instant("received_at").notNull(),
    handledAt: instant("handled_at"),
  },
  (t) => [index("linear_delivery_pending_idx").on(t.handledAt, t.receivedAt)]
);
