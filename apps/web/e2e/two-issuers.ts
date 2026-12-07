import { createHash, randomBytes } from "node:crypto";
import { MCP_PATH } from "@avazal/schema/public/endpoints";
import {
  OAUTH_ACCESS_TOKEN_PREFIX,
  OAUTH_CLIENT_ID_PREFIX,
} from "@avazal/schema/public/oauth";
import {
  type APIRequestContext,
  type APIResponse,
  expect,
} from "@playwright/test";

export const WEB = process.env.E2E_WEB_URL ?? "";
export const REDIRECT = "http://127.0.0.1:33420/callback";
export const STATE = "two-issuers";

export interface Issuer {
  readonly access: string;
  readonly client: string;
  readonly issuer: string;
  readonly name: string;
  readonly resource: string;
  readonly scope: string;
}

export const workspace: Issuer = {
  name: "Workspace",
  issuer: `${WEB}/api/auth`,
  resource: `${WEB}${MCP_PATH}`,
  scope: "messages:read offline_access",
  access: OAUTH_ACCESS_TOKEN_PREFIX,
  client: OAUTH_CLIENT_ID_PREFIX,
};

export const ledger: Issuer = {
  name: "Ledger",
  issuer: `${WEB}/api/ledger/auth`,
  resource: `${process.env.LEDGER_API_URL ?? ""}/mcp`,
  scope: "ledger:read offline_access",
  access: "avl_at_",
  client: "avl_ci_",
};

export const issuers = [workspace, ledger] as const;

export const setCookies = (headers: readonly { readonly name: string }[]) =>
  headers.filter(({ name }) => name.toLowerCase() === "set-cookie");

export const metadataUrl = ({ issuer }: Issuer) => {
  const url = new URL(issuer);
  return `${url.origin}/.well-known/oauth-authorization-server${url.pathname}`;
};

const isLedger = (url: string) =>
  url.startsWith(`${ledger.issuer}/`) || url === metadataUrl(ledger);

export const send = async (request: Promise<APIResponse>) => {
  const response = await request;
  if (isLedger(response.url())) {
    expect(setCookies(response.headersArray()), response.url()).toEqual([]);
  }
  return response;
};

export const discover = (api: APIRequestContext, issuer: Issuer) =>
  send(api.get(metadataUrl(issuer)));

export const register = async (api: APIRequestContext, issuer: Issuer) => {
  const response = await send(
    api.post(`${issuer.issuer}/oauth2/register`, {
      data: {
        client_name: `E2E ${issuer.name} client`,
        redirect_uris: [REDIRECT],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      },
    })
  );
  expect(response.ok(), `${issuer.name} registration`).toBe(true);
  expect(setCookies(response.headersArray())).toEqual([]);
  const { client_id: clientId } = await response.json();
  expect(clientId.startsWith(issuer.client)).toBe(true);
  return clientId as string;
};

export const pkce = () => {
  const verifier = randomBytes(32).toString("base64url");
  return {
    verifier,
    challenge: createHash("sha256").update(verifier).digest("base64url"),
  };
};

export const authorizeUrl = (
  issuer: Issuer,
  clientId: string,
  challenge: string
) =>
  `${issuer.issuer}/oauth2/authorize?${new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT,
    scope: issuer.scope,
    state: STATE,
    resource: issuer.resource,
    code_challenge: challenge,
    code_challenge_method: "S256",
  })}`;

export interface Grant {
  readonly clientId: string;
  readonly code: string;
  readonly verifier: string;
}

export const grant = async (
  browser: APIRequestContext,
  issuer: Issuer,
  clientId: string
): Promise<Grant> => {
  const { verifier, challenge } = pkce();
  const started = await send(
    browser.get(authorizeUrl(issuer, clientId, challenge), { maxRedirects: 0 })
  );
  expect(started.status(), `${issuer.name} authorize`).toBe(302);
  const next = new URL(started.headers().location ?? "", WEB);
  const consented = next.href.startsWith(REDIRECT)
    ? undefined
    : await send(
        browser.post(`${issuer.issuer}/oauth2/consent`, {
          data: {
            accept: true,
            scope: issuer.scope,
            oauth_query: next.search.slice(1),
          },
          headers: { origin: WEB },
        })
      );
  expect(consented?.ok() ?? true, `${issuer.name} consent`).toBe(true);
  const back = consented ? new URL((await consented.json()).url) : next;
  expect(back.searchParams.get("state")).toBe(STATE);
  expect(back.searchParams.get("iss")).toBe(issuer.issuer);
  return { clientId, code: back.searchParams.get("code") ?? "", verifier };
};

const token = async (
  api: APIRequestContext,
  issuer: Issuer,
  form: Record<string, string>
) => {
  const response = await send(
    api.post(`${issuer.issuer}/oauth2/token`, { form })
  );
  return { body: await response.json(), status: response.status() };
};

export const exchange = (
  api: APIRequestContext,
  issuer: Issuer,
  { clientId, code, verifier }: Grant,
  resource: string | null = issuer.resource
) =>
  token(api, issuer, {
    grant_type: "authorization_code",
    code,
    redirect_uri: REDIRECT,
    client_id: clientId,
    code_verifier: verifier,
    ...(resource === null ? {} : { resource }),
  });

export const refresh = (
  api: APIRequestContext,
  issuer: Issuer,
  clientId: string,
  refreshToken: string
) =>
  token(api, issuer, {
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: clientId,
    resource: issuer.resource,
  });

export const revoke = (
  api: APIRequestContext,
  issuer: Issuer,
  clientId: string,
  accessToken: string
) =>
  send(
    api.post(`${issuer.issuer}/oauth2/revoke`, {
      form: {
        token: accessToken,
        token_type_hint: "access_token",
        client_id: clientId,
      },
    })
  );

export const mcpStatus = async (
  api: APIRequestContext,
  { resource }: Issuer,
  accessToken: string
) =>
  (
    await api.post(resource, {
      headers: {
        accept: "application/json, text/event-stream",
        authorization: `Bearer ${accessToken}`,
      },
      data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
    })
  ).status();

export const connect = async (
  browser: APIRequestContext,
  api: APIRequestContext,
  issuer: Issuer
) => {
  const granted = await grant(browser, issuer, await register(api, issuer));
  const issued = await exchange(api, issuer, granted);
  expect(issued.status, `${issuer.name} code exchange`).toBe(200);
  return {
    clientId: granted.clientId,
    access: issued.body.access_token as string,
    refresh: issued.body.refresh_token as string,
  };
};
