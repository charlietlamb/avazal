import {
  bearerOf,
  consent,
  type Grant,
  grantFor,
  refreshedGrant,
  refreshTokenOf,
} from "./consent";
import type { FakeState } from "./fake-state";
import { guarded } from "./guard";

const base64Url = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const profileName = (email: string) => {
  const local = email.split("@")[0] ?? email;
  return local.charAt(0).toUpperCase() + local.slice(1);
};

export const subjectOf = (emailAddress: string) => `sub-${emailAddress}`;

const idToken = (email: string, clientId: string, now: number) =>
  [
    base64Url({ alg: "none", typ: "JWT" }),
    base64Url({
      iss: "https://accounts.google.com",
      aud: clientId,
      sub: subjectOf(email),
      email,
      email_verified: true,
      name: profileName(email),
      iat: Math.floor(now / 1000),
      exp: Math.floor(now / 1000) + 3600,
    }),
    "fake",
  ].join(".");

const tokenResponse = async (
  state: FakeState,
  request: Request,
  now: number
) => {
  const form = new URLSearchParams(await request.text());
  const grant = form.get("grant_type");
  if (state.revoked && grant === "refresh_token") {
    return Response.json(
      {
        error: "invalid_grant",
        error_description: "Token has been expired or revoked.",
      },
      { status: 400 }
    );
  }
  if (grant === "authorization_code" && state.revoked) {
    state.revoked = false;
    state.accessTokens.clear();
  }
  const owner = state.mailbox.emailAddress;
  const granted: Grant =
    grant === "authorization_code"
      ? grantFor(state.consent, owner, form.get("code"))
      : refreshedGrant(state.consent, owner, form.get("refresh_token"));
  const accessToken = `fake-access-${state.consent.tokens.size + 1}`;
  state.accessTokens.add(accessToken);
  state.consent.tokens.set(accessToken, granted);
  return Response.json({
    access_token: accessToken,
    expires_in: 3599,
    token_type: "Bearer",
    scope: granted.scopes.join(" "),
    ...(grant === "authorization_code"
      ? {
          refresh_token: refreshTokenOf(granted.email),
          id_token: idToken(granted.email, form.get("client_id") ?? "", now),
        }
      : {}),
  });
};

export const identityRoute = (
  state: FakeState,
  request: Request,
  url: URL,
  now: number
): Promise<Response> | undefined => {
  if (url.pathname === "/token" && request.method === "POST") {
    state.requests.push({ method: "POST", path: url.pathname, query: "" });
    return tokenResponse(state, request, now);
  }
  if (url.pathname === "/revoke" && request.method === "POST") {
    state.requests.push({ method: "POST", path: url.pathname, query: "" });
    return Promise.resolve(new Response(null, { status: 200 }));
  }
  if (url.pathname === "/o/oauth2/v2/auth" && request.method === "GET") {
    const redirect = consent(state.consent, state.mailbox.emailAddress, url);
    return Promise.resolve(Response.redirect(redirect.toString(), 302));
  }
  if (url.pathname === "/userinfo" && request.method === "GET") {
    const email =
      state.consent.tokens.get(bearerOf(request) ?? "")?.email ??
      state.mailbox.emailAddress;
    return guarded(state, request, now, () =>
      Promise.resolve(
        Response.json({
          sub: subjectOf(email),
          email,
          email_verified: true,
          name: profileName(email),
        })
      )
    );
  }
  return;
};
