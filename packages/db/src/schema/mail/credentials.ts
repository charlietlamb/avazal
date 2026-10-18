import { pgTable, text } from "drizzle-orm/pg-core";
import { mailAccount } from "./accounts";
import { instant, organizationId } from "./columns";

export const mailCredential = pgTable("mail_credentials", {
  accountId: text("account_id")
    .primaryKey()
    .references(() => mailAccount.id, { onDelete: "cascade" }),
  organizationId: organizationId(),
  wrappedKey: text("wrapped_key").notNull(),
  sealedRefreshToken: text("sealed_refresh_token").notNull(),
  sealedAccessToken: text("sealed_access_token"),
  accessTokenExpiresAt: instant("access_token_expires_at"),
  scope: text("scope").notNull(),
  createdAt: instant("created_at").notNull(),
  updatedAt: instant("updated_at").notNull(),
});
