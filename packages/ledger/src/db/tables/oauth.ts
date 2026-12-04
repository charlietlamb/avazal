import { oauthTables } from "@avazal/accounts/tables/oauth";
import { ledger } from "../ledger-schema";

export const {
  oauthAccessToken,
  oauthClient,
  oauthConsent,
  oauthRefreshToken,
} = oauthTables(ledger.table);
