import type { ReactNode } from "react";
import type { ConsentState } from "@/components/dev/dev-states";
import { PREVIEW_USER } from "@/components/dev/preview-user";
import { OAuthAnswered } from "@/components/oauth/oauth-answered";
import { OAuthConsent } from "@/components/oauth/oauth-consent";
import {
  OAUTH_EXPIRED,
  OAUTH_LOADING,
  OAUTH_NO_WORKSPACE,
} from "@/components/oauth/oauth-notices";
import { OAuthSignIn } from "@/components/oauth/oauth-sign-in";
import type { Organization } from "@/components/oauth/oauth-types";
import { LEDGER_SCOPE_GROUPS } from "@/oauth/ledger-scope-groups";
import type { OAuthApp } from "@/oauth/oauth-api";
import type { OAuthIssuer } from "@/oauth/oauth-issuer";
import type { OAuthRequest } from "@/oauth/oauth-request";

const APP: OAuthApp = { client_id: "dev", client_name: "Claude Code" };

const REQUEST: OAuthRequest = {
  clientId: "dev",
  redirectHost: "localhost:49594",
  requested: LEDGER_SCOPE_GROUPS.flatMap((group) =>
    group.scopes.map((scope) => scope.id)
  ),
};

const ISSUER: OAuthIssuer = {
  id: "dev",
  post: () => new Promise(() => undefined),
  scopeGroups: LEDGER_SCOPE_GROUPS,
  setActive: () => Promise.resolve(),
  signIn: () => undefined,
};

const organization = (id: string, name: string) =>
  ({
    createdAt: new Date(0),
    id,
    logo: null,
    metadata: null,
    name,
    slug: id,
  }) as Organization;

const AUTUMN = organization("autumn", "Autumn");
const CALLBACK = "http://localhost:49594/callback";

const consent = (organizations: readonly Organization[]) => (
  <OAuthConsent
    activeId={AUTUMN.id}
    app={APP}
    issuer={ISSUER}
    organizations={organizations}
    request={REQUEST}
    selectedId={AUTUMN.id}
    user={PREVIEW_USER}
  />
);

const STATES: Readonly<Record<ConsentState, ReactNode>> = {
  default: consent([AUTUMN]),
  workspaces: consent([AUTUMN, organization("hoplite", "Hoplite Labs")]),
  "sign-in": (
    <OAuthSignIn
      app={APP}
      redirectHost={REQUEST.redirectHost}
      signIn={() => undefined}
    />
  ),
  loading: OAUTH_LOADING,
  expired: OAUTH_EXPIRED,
  "no-workspace": OAUTH_NO_WORKSPACE,
  allowed: (
    <OAuthAnswered
      answer={{ outcome: "allowed", url: CALLBACK }}
      app={APP}
      redirectHost={REQUEST.redirectHost}
    />
  ),
  denied: (
    <OAuthAnswered
      answer={{ outcome: "denied", url: CALLBACK }}
      app={APP}
      redirectHost={REQUEST.redirectHost}
    />
  ),
};

export function ConsentPreview({ state }: { readonly state: ConsentState }) {
  return STATES[state];
}
