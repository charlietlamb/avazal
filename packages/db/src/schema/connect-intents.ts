import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { organization } from "@avazal/accounts/tables/organizations";
import { session } from "@avazal/accounts/tables/sessions";
import { user } from "@avazal/accounts/tables/users";
import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import { organizationId } from "./columns";

export const CONNECT_PROVIDERS = ["github", "linear"] as const;
export type ConnectProvider = (typeof CONNECT_PROVIDERS)[number];

export const connectIntent = pgTable(
  "connect_intent",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: text("provider").$type<ConnectProvider>().notNull(),
    organizationId: organizationId().references(() => organization.id, {
      onDelete: "cascade",
    }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sessionId: text("session_id")
      .notNull()
      .references(() => session.id, { onDelete: "cascade" }),
    accountId: text("account_id"),
    expiresAt: instant("expires_at").notNull(),
  },
  (table) => [
    oneOf("connect_intent_provider_check", table.provider, CONNECT_PROVIDERS),
  ]
);
