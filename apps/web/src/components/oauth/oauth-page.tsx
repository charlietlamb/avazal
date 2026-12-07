import { useQuery } from "@tanstack/react-query";
import { OAuthConsent } from "@/components/oauth/oauth-consent";
import {
  OAUTH_EXPIRED,
  OAUTH_LOADING,
  OAUTH_NO_WORKSPACE,
} from "@/components/oauth/oauth-notices";
import { OAuthSignIn } from "@/components/oauth/oauth-sign-in";
import { useWorkspaces } from "@/components/shell/account/use-workspaces";
import { authClient } from "@/lib/auth/auth-client";
import { oauthAppQuery } from "@/oauth/oauth-api";
import type { OAuthIssuer } from "@/oauth/oauth-issuer";
import type { OAuthRequest } from "@/oauth/oauth-request";

export function OAuthPage({
  issuer,
  request,
}: {
  readonly issuer: OAuthIssuer;
  readonly request: OAuthRequest;
}) {
  const session = authClient.useSession();
  const workspaces = useWorkspaces();
  const app = useQuery({
    ...oauthAppQuery(issuer, request.clientId ?? ""),
    enabled: request.clientId !== null,
  });
  if (request.clientId === null || app.isError) {
    return OAUTH_EXPIRED;
  }
  if (session.isPending || app.isPending) {
    return OAUTH_LOADING;
  }
  if (session.data === null) {
    return (
      <OAuthSignIn
        app={app.data}
        redirectHost={request.redirectHost}
        signIn={issuer.signIn}
      />
    );
  }
  if (workspaces.pending) {
    return OAUTH_LOADING;
  }
  const selectedId = workspaces.active?.id ?? workspaces.organizations[0]?.id;
  if (selectedId === undefined) {
    return OAUTH_NO_WORKSPACE;
  }
  return (
    <OAuthConsent
      activeId={workspaces.activeId}
      app={app.data}
      issuer={issuer}
      organizations={workspaces.organizations}
      request={request}
      selectedId={selectedId}
      user={session.data.user}
    />
  );
}
