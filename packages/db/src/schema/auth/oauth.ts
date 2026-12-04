import { oauthTables } from "@avazal/accounts/tables/oauth";
import { pgTable } from "drizzle-orm/pg-core";

export const {
  oauthAccessToken,
  oauthClient,
  oauthConsent,
  oauthRefreshToken,
} = oauthTables(pgTable);
