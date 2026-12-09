import { account } from "@avazal/accounts/tables/accounts";
import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { organization } from "@avazal/accounts/tables/organizations";
import { user } from "@avazal/accounts/tables/users";
import { MailProviderId } from "@avazal/schema/mail/api/inbox";
import { MailAccountStatusTag } from "@avazal/schema/mail/events";
import {
  bigint,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const mailAccount = pgTable(
  "mail_accounts",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    authAccountId: text("auth_account_id").references(() => account.id, {
      onDelete: "set null",
    }),
    provider: text("provider").notNull(),
    email: text("email"),
    status: text("status").notNull(),
    disconnectStartedAt: instant("disconnect_started_at"),
    statusReason: text("status_reason"),
    scope: text("scope"),
    permissionRequestedAt: instant("permission_requested_at"),
    eventSeq: bigint("event_seq", { mode: "number" }).notNull().default(0),
    tokenFailures: integer("token_failures").notNull().default(0),
    tokenFailingSince: instant("token_failing_since"),
    syncCursor: jsonb("sync_cursor"),
    backfillPageToken: text("backfill_page_token"),
    backfillCompletedAt: instant("backfill_completed_at"),
    backfillProgressAt: instant("backfill_progress_at"),
    watchExpiresAt: instant("watch_expires_at"),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("mail_accounts_auth_account_idx").on(table.authAccountId),
    unique("mail_accounts_id_org_key").on(table.id, table.organizationId),
    unique("mail_accounts_id_user_key").on(table.id, table.userId),
    index("mail_accounts_provider_email_idx").on(table.provider, table.email),
    index("mail_accounts_status_idx").on(table.status),
    index("mail_accounts_user_idx").on(table.userId),
    oneOf(
      "mail_accounts_status_check",
      table.status,
      MailAccountStatusTag.literals
    ),
    oneOf(
      "mail_accounts_provider_check",
      table.provider,
      MailProviderId.literals
    ),
  ]
);
