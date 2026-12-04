import { SIGN_IN_RESULT_PATH } from "@avazal/schema/errors";
import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { createAuthClient } from "better-auth/react";
import { attempt } from "@/errors/show-error-toast";
import { currentPath } from "@/lib/auth/auth-client";
import { unwrap } from "@/lib/auth/auth-result";
import { LEDGER_AUTH_PATH } from "@/oauth/ledger-auth-path";
import type { OAuthIssuer } from "@/oauth/oauth-issuer";

const issuerClient = createAuthClient({
  basePath: LEDGER_AUTH_PATH,
  plugins: [oauthProviderClient()],
});

const workspaceClient = createAuthClient();

export const ledgerIssuer: OAuthIssuer = {
  id: "ledger",
  post: (path, body) =>
    unwrap(issuerClient.$fetch<unknown>(path, { method: "POST", body })),
  scopeLabels: {
    "ledger:read": "Read events and chains",
    "ledger:write": "Record events",
    "links:decide": "Confirm and reject links",
    "triggers:write": "Manage triggers",
    "people:link": "Link people across tools",
  },
  setActive: (organizationId) =>
    unwrap(
      workspaceClient.$fetch<unknown>("/organization/set-active", {
        method: "POST",
        body: { organizationId },
      })
    ),
  signIn: attempt(() =>
    unwrap(
      workspaceClient.signIn.social({
        provider: "google",
        callbackURL: currentPath(),
        errorCallbackURL: SIGN_IN_RESULT_PATH,
      })
    )
  ),
};
