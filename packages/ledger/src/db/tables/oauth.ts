import { accountTable } from "@avazal/accounts/tables/accounts";
import { oauthTables } from "@avazal/accounts/tables/oauth";
import { verificationTable } from "@avazal/accounts/tables/verifications";
import { ledger } from "../ledger-schema";

export const {
  oauthAccessToken,
  oauthClient,
  oauthConsent,
  oauthRefreshToken,
} = oauthTables(ledger.table);

export const verification = verificationTable(ledger.table, "verification");

export const account = accountTable(ledger.table, "account");
