import { account } from "@avazal/accounts/tables/accounts";
import { invitation } from "@avazal/accounts/tables/invitations";
import { member } from "@avazal/accounts/tables/members";
import { organization } from "@avazal/accounts/tables/organizations";
import { session } from "@avazal/accounts/tables/sessions";
import { user } from "@avazal/accounts/tables/users";
import { verification } from "@avazal/accounts/tables/verifications";
import { makeDatabase } from "@avazal/db-client/make-database";
import {
  oauthAccessToken,
  oauthClient,
  oauthConsent,
  oauthRefreshToken,
} from "@avazal/ledger/db/tables/oauth";
import { Context, type Effect, Layer } from "effect";

export const authSchema = {
  account,
  invitation,
  member,
  organization,
  session,
  user,
  verification,
  ledgerOauthAccessToken: oauthAccessToken,
  ledgerOauthClient: oauthClient,
  ledgerOauthConsent: oauthConsent,
  ledgerOauthRefreshToken: oauthRefreshToken,
};

export const oauthModels = {
  oauthAccessToken: { modelName: "ledgerOauthAccessToken" },
  oauthClient: { modelName: "ledgerOauthClient" },
  oauthConsent: { modelName: "ledgerOauthConsent" },
  oauthRefreshToken: { modelName: "ledgerOauthRefreshToken" },
};

const makeAuthDatabase = makeDatabase(authSchema);

export class AuthDatabase extends Context.Tag(
  "@avazal/ledger-api/AuthDatabase"
)<AuthDatabase, Effect.Effect.Success<typeof makeAuthDatabase>>() {}

export const AuthDatabaseLive = Layer.scoped(AuthDatabase, makeAuthDatabase);
