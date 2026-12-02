import { AgentScope } from "@avazal/schema/agents/agent-scopes";
import { areasWithin } from "@avazal/schema/agents/scope-levels";
import { Schema } from "effect";
import type { OAuthApp } from "@/oauth/oauth-api";

const isAgentScope = Schema.is(AgentScope);

export interface OAuthRequest {
  readonly clientId: string | null;
  readonly redirectHost: string | null;
  readonly requested: readonly string[];
}

const hostOf = (url: string | null) =>
  url === null || !URL.canParse(url) ? null : new URL(url).host || null;

export const readOAuthRequest = (search: string): OAuthRequest => {
  const params = new URLSearchParams(search);
  return {
    clientId: params.get("client_id"),
    redirectHost: hostOf(params.get("redirect_uri")),
    requested: params.get("scope")?.split(" ").filter(Boolean) ?? [],
  };
};

export const requestedAreas = (request: OAuthRequest) =>
  areasWithin(request.requested.filter(isAgentScope));

export const keptScopes = (request: OAuthRequest) =>
  request.requested.filter((scope) => !isAgentScope(scope));

export const appName = (app: OAuthApp | undefined) =>
  app?.client_name?.trim() || "An app";
