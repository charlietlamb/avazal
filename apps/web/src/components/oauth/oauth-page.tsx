import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { LandingMark } from "@/components/landing/landing-mark";
import { OAuthConsent } from "@/components/oauth/oauth-consent";
import { OAUTH_COLUMN, OAuthFrame } from "@/components/oauth/oauth-frame";
import { OAuthSignIn } from "@/components/oauth/oauth-sign-in";
import { SharedCardShell } from "@/components/shared/shared-card-shell";
import { useWorkspaces } from "@/components/shell/account/use-workspaces";
import { authClient } from "@/lib/auth/auth-client";
import { oauthAppQuery } from "@/oauth/oauth-api";
import type { OAuthIssuer } from "@/oauth/oauth-issuer";
import type { OAuthRequest } from "@/oauth/oauth-request";

const SKELETON = (
  <SharedCardShell backdrop={null}>
    <div aria-busy className={cn(OAUTH_COLUMN, "gap-3")}>
      <span className="skeleton-block size-10 rounded-lg" />
      <span className="skeleton-block mt-3 h-7 w-72 rounded-sm" />
      <span className="skeleton-block mt-7 h-33 w-full rounded-sm" />
      <span className="skeleton-block mt-3 h-40 w-full rounded-sm" />
    </div>
  </SharedCardShell>
);

const notice = (title: string, body: string) => (
  <OAuthFrame
    body={body}
    mark={<LandingMark className="size-7" />}
    title={title}
  />
);

const EXPIRED = notice(
  "This sign-in link has expired",
  "Go back to the app and connect again."
);

const NO_WORKSPACE = notice(
  "You're not in a workspace yet",
  "Apps connect to a workspace. Join or create one in Avazal, then connect again."
);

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
    return EXPIRED;
  }
  if (session.isPending || app.isPending) {
    return SKELETON;
  }
  if (session.data === null) {
    return <OAuthSignIn app={app.data} signIn={issuer.signIn} />;
  }
  if (workspaces.pending) {
    return SKELETON;
  }
  const selectedId = workspaces.active?.id ?? workspaces.organizations[0]?.id;
  if (selectedId === undefined) {
    return NO_WORKSPACE;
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
