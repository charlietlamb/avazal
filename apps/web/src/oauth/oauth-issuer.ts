import type { Icon } from "@phosphor-icons/react";

export interface OAuthScope {
  readonly icon: Icon;
  readonly id: string;
  readonly label: string;
}

export interface OAuthScopeGroup {
  readonly label: string;
  readonly scopes: readonly OAuthScope[];
}

export interface OAuthIssuer {
  readonly id: string;
  readonly post: (path: string, body: object) => Promise<unknown>;
  readonly scopeGroups: readonly OAuthScopeGroup[] | null;
  readonly setActive: (organizationId: string) => Promise<unknown>;
  readonly signIn: () => void;
}
