import { createHash } from "node:crypto";
import { type Params, SlackError, textParam } from "./http/params";

export interface ScopeRequest {
  readonly scope: readonly string[];
  readonly userScope: readonly string[];
}

interface PendingCode {
  readonly botScopes: readonly string[];
  readonly codeChallenge: string | undefined;
  readonly flow: ConsentFlow;
  readonly nonce: string | undefined;
  readonly redirectUri: string;
  readonly scopes: readonly string[];
  readonly userId: string;
}

export interface ConsentState {
  readonly codes: Map<string, PendingCode>;
  consentingUser: string;
  refuseNext: string | null;
  readonly requests: ScopeRequest[];
}

export interface ClientCredentials {
  readonly clientId: string;
  readonly clientSecret: string;
}

export const makeConsentState = (consentingUser: string): ConsentState => ({
  codes: new Map(),
  consentingUser,
  refuseNext: null,
  requests: [],
});

const SCOPE_SEPARATOR = /[\s,]+/;

const scopesOf = (url: URL, key: string) =>
  (url.searchParams.get(key) ?? "").split(SCOPE_SEPARATOR).filter(Boolean);

export type ConsentFlow = "oauth" | "openid";

export const authorize = (
  consent: ConsentState,
  credentials: ClientCredentials,
  url: URL,
  flow: ConsentFlow = "oauth"
) => {
  const redirectUri = url.searchParams.get("redirect_uri");
  if (
    redirectUri === null ||
    url.searchParams.get("client_id") !== credentials.clientId
  ) {
    return new Response("invalid_client_id or redirect_uri", { status: 400 });
  }
  const redirect = new URL(redirectUri);
  const botScopes = flow === "oauth" ? scopesOf(url, "scope") : [];
  const userScope = scopesOf(url, flow === "oauth" ? "user_scope" : "scope");
  consent.requests.push({ scope: botScopes, userScope });
  if (consent.refuseNext === null) {
    const code = `fake-code-${consent.requests.length}`;
    consent.codes.set(code, {
      botScopes,
      codeChallenge: url.searchParams.get("code_challenge") ?? undefined,
      flow,
      nonce: url.searchParams.get("nonce") ?? undefined,
      redirectUri,
      scopes: [...userScope, ...scopesOf(url, "user_optional")],
      userId: consent.consentingUser,
    });
    redirect.searchParams.set("code", code);
  } else {
    redirect.searchParams.set("error", consent.refuseNext);
    consent.refuseNext = null;
  }
  redirect.searchParams.set("state", url.searchParams.get("state") ?? "");
  return Response.redirect(redirect.toString(), 302);
};

const basicCredentials = (request: Request) => {
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Basic ")) {
    return {};
  }
  const [clientId, clientSecret] = Buffer.from(
    header.slice("Basic ".length),
    "base64"
  )
    .toString()
    .split(":");
  return { client_id: clientId, client_secret: clientSecret };
};

const challengeOf = (verifier: string) =>
  createHash("sha256").update(verifier).digest("base64url");

export const exchangeCode = (
  consent: ConsentState,
  credentials: ClientCredentials,
  request: Request,
  params: Params,
  flow: ConsentFlow = "oauth"
) => {
  const merged = { ...params, ...basicCredentials(request) };
  if (textParam(merged, "client_id") !== credentials.clientId) {
    throw new SlackError({ code: "invalid_client_id" });
  }
  if (textParam(merged, "client_secret") !== credentials.clientSecret) {
    throw new SlackError({ code: "bad_client_secret" });
  }
  const code = textParam(params, "code") ?? "";
  const pending = consent.codes.get(code);
  if (pending === undefined || pending.flow !== flow) {
    throw new SlackError({ code: "invalid_code" });
  }
  consent.codes.delete(code);
  const redirectUri = textParam(params, "redirect_uri");
  if (redirectUri !== undefined && redirectUri !== pending.redirectUri) {
    throw new SlackError({ code: "bad_redirect_uri" });
  }
  const verifier = textParam(params, "code_verifier");
  if (
    pending.codeChallenge !== undefined &&
    (verifier === undefined || challengeOf(verifier) !== pending.codeChallenge)
  ) {
    throw new SlackError({ code: "invalid_code_verifier" });
  }
  return pending;
};
