import { useQuery } from "@tanstack/react-query";
import { AccessCard } from "@/components/auth/request-access/access-card";
import { LandingMark } from "@/components/landing/landing-mark";
import { OAuthConsent } from "@/components/oauth/oauth-consent";
import { OAuthSignIn } from "@/components/oauth/oauth-sign-in";
import { SharedCardFrame } from "@/components/shared/shared-card-frame";
import { SharedCardShell } from "@/components/shared/shared-card-shell";
import { useWorkspaces } from "@/components/shell/account/use-workspaces";
import { authClient } from "@/lib/auth/auth-client";
import { oauthAppQuery } from "@/oauth/oauth-api";
import type { OAuthIssuer } from "@/oauth/oauth-issuer";
import type { OAuthRequest } from "@/oauth/oauth-request";

function OAuthSkeleton() {
  return (
    <SharedCardShell backdrop={null}>
      <AccessCard aria-busy className="gap-3">
        <span className="skeleton-block size-10 rounded-lg" />
        <span className="skeleton-block mt-2 h-5 w-64 rounded-sm" />
        <span className="skeleton-block h-4 w-80 rounded-sm" />
        <span className="skeleton-block mt-4 h-9 w-full rounded-md" />
      </AccessCard>
    </SharedCardShell>
  );
}

function OAuthNotice({
  body,
  title,
}: {
  readonly body: string;
  readonly title: string;
}) {
  return (
    <SharedCardFrame
      backdrop={null}
      body={body}
      mark={<LandingMark className="size-7" />}
      title={title}
    />
  );
}

const EXPIRED = (
  <OAuthNotice
    body="Go back to the app and connect again."
    title="This sign-in link has expired"
  />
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
    return <OAuthSkeleton />;
  }
  if (session.data === null) {
    return <OAuthSignIn app={app.data} signIn={issuer.signIn} />;
  }
  if (workspaces.pending) {
    return <OAuthSkeleton />;
  }
  const selectedId = workspaces.active?.id ?? workspaces.organizations[0]?.id;
  if (selectedId === undefined) {
    return (
      <OAuthNotice
        body="Apps connect to a workspace. Join or create one in Avazal, then connect again."
        title="You're not in a workspace yet"
      />
    );
  }
  return (
    <OAuthConsent
      activeId={workspaces.activeId}
      app={app.data}
      email={session.data.user.email}
      issuer={issuer}
      organizations={workspaces.organizations}
      request={request}
      selectedId={selectedId}
    />
  );
}
