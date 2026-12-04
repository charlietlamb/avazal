import { instant } from "@avazal/accounts/tables/columns";
import { organization } from "@avazal/accounts/tables/organizations";
import { session } from "@avazal/accounts/tables/sessions";
import { user } from "@avazal/accounts/tables/users";
import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const githubInstallIntent = pgTable("github_install_intent", {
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
  githubAccountId: text("github_account_id"),
  expiresAt: instant("expires_at").notNull(),
});

export const githubInstallation = pgTable(
  "github_installation",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    githubOwnerId: text("github_owner_id").notNull(),
    repositoryIds: jsonb("repository_ids").$type<readonly string[]>().notNull(),
    boundAt: instant("bound_at").notNull(),
  },
  (t) => [
    unique("github_installation_tenant_unique").on(t.id, t.organizationId),
  ]
);

export const githubDelivery = pgTable(
  "github_delivery",
  {
    id: uuid("id").primaryKey(),
    event: text("event").notNull(),
    installationId: text("installation_id"),
    repositoryId: text("repository_id"),
    facts: jsonb("facts").notNull(),
    receivedAt: instant("received_at").notNull(),
    reconciledAt: instant("reconciled_at"),
    dueAt: instant("due_at").notNull().defaultNow(),
    fence: integer("fence").notNull().default(0),
  },
  (t) => [index("github_delivery_due_idx").on(t.reconciledAt, t.dueAt)]
);
