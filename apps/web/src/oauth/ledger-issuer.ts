import { LEDGER_SCOPE_LABELS } from "@avazal/ledger/schema/oauth-scopes";
import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { createAuthClient } from "better-auth/react";
import { attempt } from "@/errors/show-error-toast";
import { currentPath } from "@/lib/auth/auth-client";
import { unwrap } from "@/lib/auth/auth-result";
import { signInWithGoogle } from "@/lib/auth/auth-session-actions";
import { LEDGER_AUTH_PATH } from "@/oauth/ledger-auth-path";
import type { OAuthIssuer } from "@/oauth/oauth-issuer";

const createClients = () => ({
  issuer: createAuthClient({
    basePath: LEDGER_AUTH_PATH,
    plugins: [oauthProviderClient()],
  }),
  workspace: createAuthClient(),
});

let clients: ReturnType<typeof createClients> | undefined;

const getClients = () => (clients ??= createClients());

export const ledgerIssuer: OAuthIssuer = {
  id: "ledger",
  post: (path, body) =>
    unwrap(getClients().issuer.$fetch<unknown>(path, { method: "POST", body })),
  scopeLabels: LEDGER_SCOPE_LABELS,
  setActive: (organizationId) =>
    unwrap(
      getClients().workspace.$fetch<unknown>("/organization/set-active", {
        method: "POST",
        body: { organizationId },
      })
    ),
  signIn: attempt(() =>
    signInWithGoogle(currentPath(), getClients().workspace)
  ),
};
