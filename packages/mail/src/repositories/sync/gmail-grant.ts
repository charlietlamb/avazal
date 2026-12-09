import { mailAccount, account as oauthAccount } from "@avazal/db/schema";
import { and, eq } from "drizzle-orm";

export const gmailGrant = and(
  eq(oauthAccount.id, mailAccount.authAccountId),
  eq(oauthAccount.userId, mailAccount.userId),
  eq(oauthAccount.providerId, "gmail")
);
