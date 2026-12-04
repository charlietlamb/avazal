import { startGoogleSignIn } from "@/errors/show-error-toast";
import { authClient } from "@/lib/auth/auth-client";
import { unwrap } from "@/lib/auth/auth-result";
import type { OAuthIssuer } from "@/oauth/oauth-issuer";

export const workspaceIssuer: OAuthIssuer = {
  id: "workspace",
  post: (path, body) =>
    unwrap(authClient.$fetch<unknown>(path, { method: "POST", body })),
  scopeLabels: null,
  setActive: (organizationId) =>
    unwrap(authClient.organization.setActive({ organizationId })),
  signIn: startGoogleSignIn,
};
