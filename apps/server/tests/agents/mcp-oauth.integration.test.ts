import { expect } from "bun:test";
import { createHash, randomBytes } from "node:crypto";
import {
  audienceDigest,
  audienceTagOf,
  tagAudience,
} from "@avazal/auth/oauth/audience-tag";
import { Database } from "@avazal/db/client";
import { member, oauthAccessToken, verification } from "@avazal/db/schema";
import { MCP_PATH } from "@avazal/schema/public/endpoints";
import { OAUTH_ACCESS_TOKEN_PREFIX } from "@avazal/schema/public/oauth";
import { type Session, signUp } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { resignContinuation } from "@avazal/testing/oauth-continuation";
import { and, eq } from "drizzle-orm";
import { Effect, Option } from "effect";
import { makeFetch } from "../../src/app";
import { ApiHarness, apiClient } from "../api-client";
import { API_ORIGIN, authSession } from "../worker/worker-harness";

const ISSUER = `${API_ORIGIN}/api/auth`;
const RESOURCE = `${API_ORIGIN}${MCP_PATH}`;
const RESOURCE_METADATA = `/.well-known/oauth-protected-resource${MCP_PATH}`;
const OPERATIONS_PATH = `${MCP_PATH}?tools=operations`;
const REDIRECT_URI = "http://127.0.0.1:33418/callback";
const SECRET = "test-secret-at-least-32-characters-long";
const REQUESTED =
  "messages:read messages:write messages:send search:read offline_access";
const APPROVED = "messages:read search:read offline_access";

const base64url = (bytes: Buffer) => bytes.toString("base64url");

const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("base64url");

const pkce = () => {
  const verifier = base64url(randomBytes(32));
  return {
    verifier,
    challenge: base64url(createHash("sha256").update(verifier).digest()),
  };
};

interface Sent {
  readonly body: any;
  readonly headers: Headers;
  readonly status: number;
}

const client = Effect.map(
  makeFetch,
  (fetch) =>
    (path: string, init: RequestInit = {}): Effect.Effect<Sent> =>
      Effect.promise(async () => {
        const response = await fetch(
          new Request(path.startsWith("http") ? path : `${API_ORIGIN}${path}`, {
            redirect: "manual",
            ...init,
          })
        );
        const text = await response.text();
        return {
          status: response.status,
          headers: response.headers,
          body: text.startsWith("{") ? JSON.parse(text) : text,
        };
      })
);

type Client = Effect.Effect.Success<typeof client>;

const form = (fields: Record<string, string>) => ({
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(fields).toString(),
});

const json = (body: unknown, headers: Record<string, string> = {}) => ({
  method: "POST",
  headers: {
    accept: "application/json, text/event-stream",
    "content-type": "application/json",
    ...headers,
  },
  body: JSON.stringify(body),
});

const mcp = (send: Client, token: string, body: unknown, path = MCP_PATH) =>
  send(path, json(body, { authorization: `Bearer ${token}` }));

const register = (send: Client) =>
  Effect.map(
    send(
      "/api/auth/oauth2/register",
      json({
        client_name: "Test MCP client",
        redirect_uris: [REDIRECT_URI],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      })
    ),
    (registered) => {
      expect([200, 201]).toContain(registered.status);
      return registered.body.client_id as string;
    }
  );

const authorizeUrl = (
  clientId: string,
  challenge: string | undefined,
  scope = REQUESTED
) =>
  `/api/auth/oauth2/authorize?${new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    scope,
    state: "state-1",
    resource: RESOURCE,
    ...(challenge === undefined
      ? {}
      : { code_challenge: challenge, code_challenge_method: "S256" }),
  })}`;

const signedIn = (email: string) =>
  Effect.gen(function* () {
    const session = yield* authSession;
    yield* signUp(session, email);
    const call = yield* apiClient(session);
    expect((yield* call("/v1/org/settings")).status).toBe(200);
    return { call, cookie: session.jar.header() };
  });

const connect = (email: string, approved = APPROVED) =>
  Effect.gen(function* () {
    const send = yield* client;
    const { call, cookie } = yield* signedIn(email);
    const clientId = yield* register(send);
    const { challenge, verifier } = pkce();
    const authorize = yield* send(authorizeUrl(clientId, challenge), {
      headers: { cookie },
    });
    expect(authorize.status).toBe(302);
    const consentPage = new URL(authorize.headers.get("location") ?? "");
    expect(consentPage.pathname).toBe("/oauth");
    const consent = yield* send(
      "/api/auth/oauth2/consent",
      json(
        {
          accept: true,
          scope: approved,
          oauth_query: consentPage.search.slice(1),
        },
        { cookie, origin: API_ORIGIN }
      )
    );
    expect(consent.status).toBe(200);
    const back = new URL(consent.body.url);
    expect(`${back.origin}${back.pathname}`).toBe(REDIRECT_URI);
    expect(back.searchParams.get("state")).toBe("state-1");
    const code = back.searchParams.get("code") ?? "";
    const exchange = (
      codeVerifier: string,
      resource: string | null = RESOURCE
    ) =>
      send(
        "/api/auth/oauth2/token",
        form({
          grant_type: "authorization_code",
          code,
          redirect_uri: REDIRECT_URI,
          client_id: clientId,
          code_verifier: codeVerifier,
          ...(resource === null ? {} : { resource }),
        })
      );
    return { call, clientId, cookie, exchange, send, verifier };
  });

const continuations = (email: string) =>
  Effect.gen(function* () {
    const send = yield* client;
    const { cookie } = yield* signedIn(email);
    const clientId = yield* register(send);
    const authorize = yield* send(authorizeUrl(clientId, pkce().challenge), {
      headers: { cookie },
    });
    const own = new URL(authorize.headers.get("location") ?? "").search.slice(
      1
    );
    expect(resignContinuation(own, SECRET)).toBe(own);
    const ledger = resignContinuation(own, SECRET, {
      client_id: "avl_ci_ledger",
    });
    return { cookie, ledger, own, send };
  });

const GOOGLE = { provider: "google", callbackURL: "/" };

const LEDGER_REFUSED = [
  ["/api/auth/sign-in/social", GOOGLE],
  ["/api/auth/organization/set-active", { organizationId: "org_any" }],
  ["/api/auth/oauth2/consent", { accept: true, scope: APPROVED }],
  ["/api/auth/oauth2/consent", { accept: false }],
  ["/api/auth/oauth2/continue", { postLogin: true }],
] as const;

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";

const idToken = (email: string) =>
  `${[{ alg: "none" }, { sub: email, email, email_verified: true, name: email }]
    .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
    .join(".")}.`;

const fakeGoogle = (email: string) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const real = globalThis.fetch;
      globalThis.fetch = Object.assign(
        (input: string | URL | Request, init?: RequestInit) =>
          String(input instanceof Request ? input.url : input).startsWith(
            GOOGLE_TOKEN_URL
          )
            ? Promise.resolve(
                Response.json({
                  access_token: "google-access",
                  id_token: idToken(email),
                  token_type: "Bearer",
                  expires_in: 3600,
                })
              )
            : real(input, init),
        real
      );
      return real;
    }),
    (real) =>
      Effect.sync(() => {
        globalThis.fetch = real;
      })
  );

const googleSignIn = (browser: Session, body: object, query = "") =>
  Effect.promise(async () => {
    const started = await browser.post(`/api/auth/sign-in/social${query}`, {
      ...GOOGLE,
      ...body,
    });
    expect(started.status).toBe(200);
    const { url } = (await started.json()) as { url: string };
    const authorize = new URL(url);
    expect(authorize.origin + authorize.pathname).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth"
    );
    expect(authorize.searchParams.get("scope")?.split(" ").sort()).toEqual([
      "email",
      "openid",
      "profile",
    ]);
    expect(authorize.searchParams.get("include_granted_scopes")).toBe("false");
    expect(authorize.searchParams.get("code_challenge_method")).toBe("S256");
    expect(authorize.searchParams.get("code_challenge")).toBeTruthy();
    const state = authorize.searchParams.get("state");
    expect(state).toBeTruthy();
    return state ?? "";
  });

const googleCallback = (browser: Session, state: string) =>
  Effect.promise(() =>
    browser.get(
      `/api/auth/callback/google?${new URLSearchParams({ code: "google-code", state })}`
    )
  );

const callbackPersisting = (query: string) =>
  Effect.gen(function* () {
    yield* fakeGoogle(`google-${randomBytes(4).toString("hex")}@agents.test`);
    const browser = yield* authSession;
    const state = yield* googleSignIn(browser, {});
    const db = yield* Database;
    yield* Effect.promise(async () => {
      const [row] = await db
        .select()
        .from(verification)
        .where(eq(verification.identifier, state));
      await db
        .update(verification)
        .set({
          value: JSON.stringify({ ...JSON.parse(row?.value ?? ""), query }),
        })
        .where(eq(verification.identifier, state));
    });
    return yield* googleCallback(browser, state);
  });

const tokensOf = (sent: Sent) => {
  expect(sent.status).toBe(200);
  return sent.body as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    scope: string;
  };
};

it.live(ApiHarness, 120_000)("mcp oauth", (it) => {
  it.effect("an anonymous mcp request points at the resource metadata", () =>
    Effect.gen(function* () {
      const send = yield* client;
      for (const path of [MCP_PATH, OPERATIONS_PATH]) {
        const denied = yield* send(
          path,
          json({ jsonrpc: "2.0", id: 1, method: "initialize" })
        );
        expect(denied.status).toBe(401);
        expect(denied.headers.get("www-authenticate")).toBe(
          `Bearer realm="avazal", resource_metadata="${API_ORIGIN}${RESOURCE_METADATA}"`
        );
      }
      const metadata = yield* send(RESOURCE_METADATA);
      expect(metadata.body.resource).toBe(RESOURCE);
    }).pipe(Effect.scoped)
  );

  it.effect("serves protected resource and authorization server metadata", () =>
    Effect.gen(function* () {
      const send = yield* client;
      const resources = yield* Effect.all(
        ["/.well-known/oauth-protected-resource", RESOURCE_METADATA].map(
          (path) => send(path)
        )
      );
      const servers = yield* Effect.all(
        [
          "/.well-known/oauth-authorization-server",
          "/.well-known/oauth-authorization-server/api/auth",
        ].map((path) => send(path))
      );

      for (const resource of resources) {
        expect(resource.status).toBe(200);
        expect(resource.headers.get("access-control-allow-origin")).toBe("*");
        expect(resource.body).toMatchObject({
          resource: RESOURCE,
          authorization_servers: [ISSUER],
          bearer_methods_supported: ["header"],
          resource_documentation: "https://docs.avazal.com/connect-mcp",
        });
        expect(resource.body.scopes_supported).toContain("messages:read");
      }
      for (const server of servers) {
        expect(server.status).toBe(200);
        expect(server.body).toMatchObject({
          issuer: ISSUER,
          authorization_endpoint: `${ISSUER}/oauth2/authorize`,
          token_endpoint: `${ISSUER}/oauth2/token`,
          registration_endpoint: `${ISSUER}/oauth2/register`,
          revocation_endpoint: `${ISSUER}/oauth2/revoke`,
          code_challenge_methods_supported: ["S256"],
        });
        expect(server.body.grant_types_supported).toEqual([
          "authorization_code",
          "refresh_token",
        ]);
      }
    }).pipe(Effect.scoped)
  );

  it.effect("authorize without pkce is refused", () =>
    Effect.gen(function* () {
      const send = yield* client;
      const { cookie } = yield* signedIn("oauth-pkce@agents.test");
      const clientId = yield* register(send);
      const refused = yield* send(authorizeUrl(clientId, undefined), {
        headers: { cookie },
      });
      const back = new URL(refused.headers.get("location") ?? "");

      expect(`${back.origin}${back.pathname}`).toBe(REDIRECT_URI);
      expect(back.searchParams.get("error")).toBe("invalid_request");
      expect(back.searchParams.get("code")).toBeNull();
    }).pipe(Effect.scoped)
  );

  it.effect("an unregistered redirect uri never receives a code", () =>
    Effect.gen(function* () {
      const send = yield* client;
      const { cookie } = yield* signedIn("oauth-redirect@agents.test");
      const clientId = yield* register(send);
      const url = authorizeUrl(clientId, pkce().challenge).replace(
        encodeURIComponent(REDIRECT_URI),
        encodeURIComponent("http://evil.test/callback")
      );
      const refused = yield* send(url, { headers: { cookie } });

      expect(refused.headers.get("location") ?? "").not.toContain("evil.test");
    }).pipe(Effect.scoped)
  );

  it.effect(
    "the code flow issues a token that acts with the approved scopes only",
    () =>
      Effect.gen(function* () {
        const { exchange, send, verifier } = yield* connect(
          "oauth-flow@agents.test"
        );
        const tokens = tokensOf(yield* exchange(verifier));
        const replay = yield* exchange(verifier);

        expect(replay.status).toBeGreaterThanOrEqual(400);
        expect(replay.body.access_token).toBeUndefined();
        expect(tokens.access_token.startsWith("avz_at_")).toBe(true);
        expect(tokens.refresh_token.startsWith("avz_rt_")).toBe(true);
        expect(tokens.expires_in).toBe(3600);
        expect(tokens.scope.split(" ").sort()).toEqual(
          APPROVED.split(" ").sort()
        );

        const me = yield* send(
          "/workspace/v1/me.get",
          json({}, { authorization: `Bearer ${tokens.access_token}` })
        );
        expect(me.status).toBe(200);
        expect(me.body.key).toMatchObject({
          name: "Test MCP client",
          scopes: ["messages:read", "search:read"],
        });

        const initialize = yield* mcp(
          send,
          tokens.access_token,
          {
            jsonrpc: "2.0",
            id: 1,
            method: "initialize",
            params: {
              protocolVersion: "2025-11-25",
              capabilities: {},
              clientInfo: { name: "Test MCP client", version: "1" },
            },
          },
          OPERATIONS_PATH
        );
        expect(initialize.status).toBe(200);
        expect(initialize.body.result.capabilities.tools).toBeDefined();

        const tools = yield* mcp(send, tokens.access_token, {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/list",
        });
        const names = (tools.body.result.tools as { name: string }[]).map(
          (tool) => tool.name
        );
        expect(names).toEqual(expect.arrayContaining(["search", "whoami"]));
        expect(names).not.toContain("send");

        const whoami = yield* mcp(send, tokens.access_token, {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: { name: "whoami", arguments: {} },
        });
        expect(whoami.body.result.isError).toBeFalsy();
        expect(JSON.stringify(whoami.body.result)).toContain(
          me.body.organizationId
        );

        const search = yield* mcp(send, tokens.access_token, {
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: { name: "search", arguments: { query: "hello" } },
        });
        expect(search.body.result.isError).toBeFalsy();

        const write = yield* send(
          "/workspace/v1/messages.create",
          json(
            { to: ["a@b.test"], subject: "Hi", draft: true },
            { authorization: `Bearer ${tokens.access_token}` }
          )
        );
        expect(write.status).toBe(403);
        expect(write.body).toMatchObject({
          _tag: "ScopeRequired",
          scope: "messages:write",
        });
      }).pipe(Effect.scoped)
  );

  it.effect("a token is only issued for the mcp resource", () =>
    Effect.gen(function* () {
      const { exchange, verifier } = yield* connect(
        "oauth-resource@agents.test"
      );
      const missing = yield* exchange(verifier, null);
      expect(missing.status).toBe(400);
      expect(missing.body.error).toBe("invalid_target");
      const foreign = yield* exchange(verifier, "https://other.test/mcp");

      expect(foreign.status).toBe(400);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "a token is tagged with its resource and a foreign tag is refused on /v1 and /mcp",
    () =>
      Effect.gen(function* () {
        const { exchange, send, verifier } = yield* connect(
          "oauth-audience@agents.test"
        );
        const tokens = tokensOf(yield* exchange(verifier));
        const minted = tokens.access_token.slice(
          OAUTH_ACCESS_TOKEN_PREFIX.length
        );
        expect(audienceTagOf(minted)).toEqual(
          Option.some(audienceDigest(RESOURCE))
        );

        const foreign = tagAudience(
          base64url(randomBytes(24)),
          "https://api.ledger.test/mcp"
        );
        const db = yield* Database;
        const [row] = yield* Effect.promise(() =>
          db
            .select()
            .from(oauthAccessToken)
            .where(eq(oauthAccessToken.token, sha256(minted)))
        );
        yield* Effect.promise(() =>
          db.insert(oauthAccessToken).values({
            ...row,
            id: base64url(randomBytes(16)),
            token: sha256(foreign),
          })
        );
        const bearer = `${OAUTH_ACCESS_TOKEN_PREFIX}${foreign}`;
        const me = yield* send(
          "/workspace/v1/me.get",
          json({}, { authorization: `Bearer ${bearer}` })
        );
        const tools = yield* mcp(send, bearer, {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/list",
        });

        expect(me.status).toBe(401);
        expect(tools.status).toBe(401);
        expect(
          (yield* send(
            "/workspace/v1/me.get",
            json({}, { authorization: `Bearer ${tokens.access_token}` })
          )).status
        ).toBe(200);
      }).pipe(Effect.scoped)
  );

  it.effect("a wrong code verifier fails and burns the code", () =>
    Effect.gen(function* () {
      const { exchange, verifier } = yield* connect(
        "oauth-verifier@agents.test"
      );
      const wrong = yield* exchange(pkce().verifier);
      const after = yield* exchange(verifier);

      expect(wrong.status).toBeGreaterThanOrEqual(400);
      expect(wrong.body.access_token).toBeUndefined();
      expect(after.status).toBeGreaterThanOrEqual(400);
    }).pipe(Effect.scoped)
  );

  it.effect("refresh tokens rotate and reusing one revokes the family", () =>
    Effect.gen(function* () {
      const { clientId, exchange, send, verifier } = yield* connect(
        "oauth-refresh@agents.test"
      );
      const first = tokensOf(yield* exchange(verifier));
      const refresh = (token: string) =>
        send(
          "/api/auth/oauth2/token",
          form({
            grant_type: "refresh_token",
            refresh_token: token,
            client_id: clientId,
            resource: RESOURCE,
          })
        );
      const me = (token: string) =>
        Effect.map(
          send(
            "/workspace/v1/me.get",
            json({}, { authorization: `Bearer ${token}` })
          ),
          (sent) => sent.status
        );
      const second = tokensOf(yield* refresh(first.refresh_token));
      expect(second.refresh_token).not.toBe(first.refresh_token);
      expect(yield* me(second.access_token)).toBe(200);

      const reused = yield* refresh(first.refresh_token);
      expect(reused.status).toBe(400);
      expect((yield* refresh(second.refresh_token)).status).toBe(400);
      expect(yield* me(second.access_token)).toBe(401);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "disconnecting the app or revoking the token stops it at once",
    () =>
      Effect.gen(function* () {
        const { call, clientId, exchange, send, verifier } = yield* connect(
          "oauth-revoke@agents.test"
        );
        const tokens = tokensOf(yield* exchange(verifier));
        const me = (token: string) =>
          send(
            "/workspace/v1/me.get",
            json({}, { authorization: `Bearer ${token}` })
          );
        expect((yield* me(tokens.access_token)).status).toBe(200);

        const listed = yield* call("/v1/agents/apps");
        expect(listed.status).toBe(200);
        expect(listed.body).toHaveLength(1);
        expect(listed.body[0]).toMatchObject({
          name: "Test MCP client",
          scopes: ["messages:read", "search:read"],
        });

        const disconnected = yield* call(
          `/v1/agents/apps/${listed.body[0].id}`,
          {
            method: "DELETE",
          }
        );
        expect(disconnected.status).toBe(204);
        expect((yield* me(tokens.access_token)).status).toBe(401);
        expect((yield* call("/v1/agents/apps")).body).toHaveLength(0);

        const again = yield* connect("oauth-revoke-2@agents.test");
        const fresh = tokensOf(yield* again.exchange(again.verifier));
        const revoked = yield* send(
          "/api/auth/oauth2/revoke",
          form({
            token: fresh.access_token,
            token_type_hint: "access_token",
            client_id: again.clientId,
          })
        );
        expect(revoked.status).toBe(200);
        expect((yield* me(fresh.access_token)).status).toBe(401);
        expect(clientId).not.toBe(again.clientId);
      }).pipe(Effect.scoped)
  );

  it.effect("an api key keeps working next to oauth", () =>
    Effect.gen(function* () {
      const { call } = yield* signedIn("oauth-key@agents.test");
      const send = yield* client;
      const created = yield* call("/v1/agents/keys", {
        method: "POST",
        body: JSON.stringify({ name: "Key", scopes: ["search:read"] }),
      });
      const secret = created.body.secret as string;
      const bearer = yield* send(
        "/workspace/v1/me.get",
        json({}, { authorization: `Bearer ${secret}` })
      );
      const header = yield* send(
        "/workspace/v1/me.get",
        json({}, { "x-api-key": secret })
      );
      const fake = yield* send(
        "/workspace/v1/me.get",
        json({}, { authorization: "Bearer avz_at_not-a-token" })
      );

      expect(bearer.status).toBe(200);
      expect(header.status).toBe(200);
      expect(bearer.body.key.scopes).toEqual(["search:read"]);
      expect(fake.status).toBe(401);
    }).pipe(Effect.scoped)
  );

  it.effect("connected apps are scoped to the approved workspace", () =>
    Effect.gen(function* () {
      const { call, exchange, send, verifier } = yield* connect(
        "oauth-workspace@agents.test"
      );
      const tokens = tokensOf(yield* exchange(verifier));
      const me = () =>
        send(
          "/workspace/v1/me.get",
          json({}, { authorization: `Bearer ${tokens.access_token}` })
        );
      const identity = yield* me();
      expect(identity.status).toBe(200);
      const listed = yield* call("/v1/agents/apps");
      expect(listed.body).toHaveLength(1);

      const other = yield* signedIn("oauth-other-workspace@agents.test");
      expect((yield* other.call("/v1/agents/apps")).body).toEqual([]);
      expect(
        (yield* other.call(`/v1/agents/apps/${listed.body[0].id}`, {
          method: "DELETE",
        })).status
      ).toBe(404);
      expect((yield* me()).status).toBe(200);

      const db = yield* Database;
      yield* Effect.promise(() =>
        db
          .delete(member)
          .where(
            and(
              eq(member.userId, identity.body.userId),
              eq(member.organizationId, identity.body.organizationId)
            )
          )
      );
      expect((yield* me()).status).toBe(401);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "refuses a Ledger-signed continuation on every continuation POST",
    () =>
      Effect.gen(function* () {
        const { cookie, ledger, own, send } = yield* continuations(
          "oauth-issuer@agents.test"
        );
        const posts = [
          ...LEDGER_REFUSED.map(
            ([path, body]) => [path, { ...body, oauth_query: ledger }] as const
          ),
          [
            "/api/auth/sign-in/social",
            { ...GOOGLE, additionalData: { query: own } },
          ] as const,
        ];
        for (const [path, body] of posts) {
          const refused = yield* send(
            path,
            json(body, { cookie, origin: API_ORIGIN })
          );
          expect(refused.status, path).toBe(400);
          expect(refused.body.error, path).toBe("invalid_issuer");
        }
      }).pipe(Effect.scoped)
  );

  it.effect(
    "Google sign-in from the Ledger page returns to Ledger consent without resuming here",
    () =>
      Effect.gen(function* () {
        const { ledger } = yield* continuations("oauth-ledger@agents.test");
        yield* fakeGoogle("google-ledger@agents.test");
        const browser = yield* authSession;
        const callbackURL = `/oauth/ledger?${ledger}`;
        const back = yield* googleCallback(
          browser,
          yield* googleSignIn(browser, {
            callbackURL,
            scopes: ["https://www.googleapis.com/auth/gmail.readonly"],
          })
        );

        expect(back.status).toBe(302);
        const location = new URL(
          back.headers.get("location") ?? "",
          API_ORIGIN
        );
        expect(`${location.pathname}${location.search}`).toBe(callbackURL);
        expect(browser.jar.header()).toContain("avazal.session_token=");
      }).pipe(Effect.scoped)
  );

  for (const callbackURL of ["/desktop/return", "/desktop/connect"]) {
    it.effect(
      `Google sign-in issues a PKCE-bound handoff to ${callbackURL} without Gmail`,
      () =>
        Effect.gen(function* () {
          yield* fakeGoogle("google-desktop@agents.test");
          const browser = yield* authSession;
          const desktop = yield* authSession;
          const { challenge, verifier } = pkce();
          const state = "desktop-state";
          const query = new URLSearchParams({
            client_id: "electron",
            code_challenge: challenge,
            code_challenge_method: "S256",
            state,
          });
          const googleState = yield* googleSignIn(
            browser,
            { callbackURL },
            `?${query}`
          );
          expect(googleState).not.toBe(state);
          expect(
            browser.jar
              .header()
              .split("; ")
              .map((part) => part.split("=")[0])
          ).toContain("avazal.transfer_token");
          const back = yield* googleCallback(browser, googleState);
          expect(back.status).toBe(302);
          expect(back.headers.get("location")).toBe(callbackURL);
          const cookie = browser.jar
            .header()
            .split("; ")
            .find((part) => part.startsWith("avazal.electron="));
          expect(Boolean(cookie)).toBe(true);
          const { identifier } = JSON.parse(
            Buffer.from(
              decodeURIComponent(
                cookie?.slice("avazal.electron=".length) ?? ""
              ),
              "base64url"
            ).toString()
          );
          const session = yield* Effect.promise(() =>
            desktop.post("/api/auth/electron/token", {
              token: identifier,
              state,
              code_verifier: verifier,
            })
          );
          expect(session.status).toBe(200);
          const result = yield* Effect.promise(() => session.json());
          expect(result).toMatchObject({
            user: { email: "google-desktop@agents.test" },
          });
        }).pipe(Effect.scoped)
    );
  }

  it.effect(
    "a Google callback resumes only a continuation this issuer signed",
    () =>
      Effect.gen(function* () {
        const { ledger, own } = yield* continuations("oauth-state@agents.test");
        const resumed = yield* callbackPersisting(own);
        const foreign = yield* callbackPersisting(ledger);
        const [resumedBody, foreignBody] = yield* Effect.promise(() =>
          Promise.all([resumed.text(), foreign.text()])
        );

        const next = new URL(JSON.parse(resumedBody).url);
        expect(next.pathname).toBe("/oauth");
        expect(next.searchParams.get("client_id")).toBe(
          new URLSearchParams(own).get("client_id")
        );
        expect(foreign.status).toBe(302);
        expect(foreign.headers.get("location")).toBe("/");
        expect(foreignBody).toBe("");
      }).pipe(Effect.scoped)
  );
});
