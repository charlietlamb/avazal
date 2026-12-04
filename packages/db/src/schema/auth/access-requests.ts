import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { organization } from "@avazal/accounts/tables/organizations";
import { user } from "@avazal/accounts/tables/users";
import { index, pgTable, text, unique } from "drizzle-orm/pg-core";

export const ACCESS_REQUEST_STATUSES = ["pending", "approved"] as const;

export const accessRequest = pgTable(
  "access_requests",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "cascade",
    }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    status: text("status").notNull().default("pending"),
    referrerUserId: text("referrer_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    sourceObjectId: text("source_object_id"),
    createdAt: instant("created_at").notNull(),
    reviewedAt: instant("reviewed_at"),
  },
  (table) => [
    unique("access_requests_organization_user_key")
      .on(table.organizationId, table.userId)
      .nullsNotDistinct(),
    index("access_requests_status_idx").on(table.status),
    oneOf(
      "access_requests_status_check",
      table.status,
      ACCESS_REQUEST_STATUSES
    ),
  ]
);
