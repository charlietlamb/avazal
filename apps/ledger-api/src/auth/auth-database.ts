import { member } from "@avazal/accounts/tables/members";
import { session } from "@avazal/accounts/tables/sessions";
import { user } from "@avazal/accounts/tables/users";
import { makeDatabase } from "@avazal/db-client/make-database";
import {
  account,
  oauthAccessToken,
  oauthClient,
  oauthConsent,
  oauthRefreshToken,
  verification,
} from "@avazal/ledger/db/tables/oauth";
import { Context, type Effect, Layer } from "effect";

export const authSchema = {
  member,
  session,
  user,
  ledgerAccount: account,
  ledgerOauthAccessToken: oauthAccessToken,
  ledgerOauthClient: oauthClient,
  ledgerOauthConsent: oauthConsent,
  ledgerOauthRefreshToken: oauthRefreshToken,
  ledgerVerification: verification,
};

export const oauthModels = {
  oauthAccessToken: { modelName: "ledgerOauthAccessToken" },
  oauthClient: { modelName: "ledgerOauthClient" },
  oauthConsent: { modelName: "ledgerOauthConsent" },
  oauthRefreshToken: { modelName: "ledgerOauthRefreshToken" },
};

export const accountModel = "ledgerAccount";

export const verificationModel = { modelName: "ledgerVerification" };

const makeAuthDatabase = makeDatabase(authSchema);

export class AuthDatabase extends Context.Tag(
  "@avazal/ledger-api/AuthDatabase"
)<AuthDatabase, Effect.Effect.Success<typeof makeAuthDatabase>>() {}

export const AuthDatabaseLive = Layer.scoped(AuthDatabase, makeAuthDatabase);
