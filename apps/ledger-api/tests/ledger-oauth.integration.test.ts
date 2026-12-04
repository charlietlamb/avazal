import { expect } from "bun:test";
import { createHash, randomBytes } from "node:crypto";
import type { MagicLink } from "@avazal/accounts/create-accounts";
import { member } from "@avazal/accounts/tables/members";
import { organization } from "@avazal/accounts/tables/organizations";
import { user } from "@avazal/accounts/tables/users";
import {
  migrationsFolder,
  migrationsTable,
} from "@avazal/ledger/db/migrations";
import { CookieJar } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { HttpApp } from "@effect/platform";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { ConfigProvider, Effect, Layer, Queue } from "effect";
import { AuthDatabase } from "../src/auth/auth-database";
import { MagicLinks } from "../src/auth/magic-links";
import { ledgerAuthLayer } from "../src/ledger-api-live";
import { makeRouter } from "../src/router";

const SITE = "http://www.localhost:3105";
const API = "http://api.localhost:3200";
const ISSUER = `${SITE}/api/auth`;
const RESOURCE = `${API}/mcp`;
const WORKSPACE_RESOURCE = "http://api.work.localhost:3003/mcp";
const REDIRECT_URI = "http://127.0.0.1:33418/callback";
const SCOPE = "ledger:read offline_access";

const sent = Effect.runSync(Queue.unbounded<MagicLink>());

const Harness = Layer.effectDiscard(
  Effect.flatMap(AuthDatabase, (db) =>
    Effect.promise(() => migrate(db, { migrationsFolder, ...migrationsTable }))
  )
).pipe(
  Layer.provideMerge(
    ledgerAuthLayer(
      TestDatabase,
      Layer.succeed(MagicLinks, {
        send: (link) => Queue.offer(sent, link).pipe(Effect.asVoid),
      })
    )
  ),
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromMap(
        new Map([
          ["BETTER_AUTH_SECRET", "test-secret-at-least-32-characters-long"],
          ["BETTER_AUTH_URL", SITE],
          ["AUTH_TRUSTED_ORIGINS", SITE],
          ["API_ORIGIN", API],
        ])
      ).pipe(ConfigProvider.orElse(() => ConfigProvider.fromEnv()))
    )
  )
);

interface Sent {
  readonly body: any;
  readonly headers: Headers;
  readonly status: number;
}

const client = Effect.gen(function* () {
  const router = yield* makeRouter;
  const handler = HttpApp.toWebHandlerRuntime(yield* Effect.runtime<never>())(
    router
  );
  return (path: string, init: RequestInit = {}, jar?: CookieJar) =>
    Effect.promise(async (): Promise<Sent> => {
      const headers = new Headers(init.headers);
      if (jar) {
        headers.set("cookie", jar.header());
      }
      const response = await handler(
        new Request(path.startsWith("http") ? path : `${API}${path}`, {
          redirect: "manual",
          ...init,
          headers,
        })
      );
      jar?.store(response);
      const text = await response.text();
      return {
        status: response.status,
        headers: response.headers,
        body: text.startsWith("{") ? JSON.parse(text) : text,
      };
    });
});

type Send = Effect.Effect.Success<typeof client>;

const json = (body: unknown, headers: Record<string, string> = {}) => ({
  method: "POST",
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});

const form = (fields: Record<string, string>) => ({
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(fields).toString(),
});

const pkce = () => {
  const verifier = randomBytes(32).toString("base64url");
  return {
    verifier,
    challenge: createHash("sha256").update(verifier).digest("base64url"),
  };
};

const seedMember = (email: string) =>
  Effect.gen(function* () {
    const db = yield* AuthDatabase;
    const id = randomBytes(6).toString("hex");
    const now = new Date();
    yield* Effect.promise(async () => {
      await db.insert(user).values({
        id: `user_${id}`,
        name: "Ledger Tester",
        email,
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      });
      await db.insert(organization).values({
        id: `org_${id}`,
        name: "Ledger Test",
        slug: `ledger-${id}`,
        createdAt: now,
      });
      await db.insert(member).values({
        id: `member_${id}`,
        organizationId: `org_${id}`,
        userId: `user_${id}`,
        role: "owner",
        createdAt: now,
      });
    });
  });

const signIn = (send: Send, email: string) =>
  Effect.gen(function* () {
    yield* seedMember(email);
    const jar = new CookieJar();
    const requested = yield* send(
      "/api/auth/sign-in/magic-link",
      json({ email, callbackURL: "/" }, { origin: SITE })
    );
    expect(requested.status).toBe(200);
    const link = yield* Queue.take(sent);
    expect(link.email).toBe(email);
    const verified = yield* send(link.url, {}, jar);
    expect(verified.status).toBe(302);
    return jar;
  });

const register = (send: Send) =>
  Effect.map(
    send(
      "/api/auth/oauth2/register",
      json({
        client_name: "Ledger test client",
        redirect_uris: [REDIRECT_URI],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      })
    ),
    (registered) => {
      expect(registered.status).toBe(200);
      return registered.body.client_id as string;
    }
  );

const authorize = (send: Send, jar: CookieJar, clientId: string) =>
  Effect.gen(function* () {
    const { challenge, verifier } = pkce();
    const started = yield* send(
      `/api/auth/oauth2/authorize?${new URLSearchParams({
        response_type: "code",
        client_id: clientId,
        redirect_uri: REDIRECT_URI,
        scope: SCOPE,
        state: "state-1",
        resource: RESOURCE,
        code_challenge: challenge,
        code_challenge_method: "S256",
      })}`,
      {},
      jar
    );
    expect(started.status).toBe(302);
    const next = new URL(started.headers.get("location") ?? "");
    const back =
      next.origin === SITE
        ? new URL(
            (yield* send(
              "/api/auth/oauth2/consent",
              json(
                {
                  accept: true,
                  scope: SCOPE,
                  oauth_query: next.search.slice(1),
                },
                { origin: SITE }
              ),
              jar
            )).body.url
          )
        : next;
    expect(`${back.origin}${back.pathname}`).toBe(REDIRECT_URI);
    return { code: back.searchParams.get("code") ?? "", verifier };
  });

const exchange = (
  send: Send,
  clientId: string,
  grant: { readonly code: string; readonly verifier: string },
  resource: string | null = RESOURCE
) =>
  send(
    "/api/auth/oauth2/token",
    form({
      grant_type: "authorization_code",
      code: grant.code,
      redirect_uri: REDIRECT_URI,
      client_id: clientId,
      code_verifier: grant.verifier,
      ...(resource === null ? {} : { resource }),
    })
  );

const refresh = (send: Send, clientId: string, token: string) =>
  send(
    "/api/auth/oauth2/token",
    form({
      grant_type: "refresh_token",
      refresh_token: token,
      client_id: clientId,
      resource: RESOURCE,
    })
  );

const toolsList = (send: Send, token?: string) =>
  send(
    "/mcp",
    json(
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
      token ? { authorization: `Bearer ${token}` } : {}
    )
  );

const rowCount = (table: string, column: string, value: string) =>
  Effect.flatMap(AuthDatabase, (db) =>
    Effect.promise(async () => {
      const { rows } = await db.execute(
        sql`select count(*)::int as count from ${sql.raw(table)} where ${sql.raw(column)} = ${value}`
      );
      return (rows[0] as { count: number }).count;
    })
  );

it.live(Harness, 120_000)("ledger oauth", (it) => {
  it.effect("names the exact issuer and resource in its metadata", () =>
    Effect.gen(function* () {
      const send = yield* client;
      const server = yield* send(
        "/.well-known/oauth-authorization-server/api/auth"
      );
      const resource = yield* send("/.well-known/oauth-protected-resource/mcp");

      expect(server.status).toBe(200);
      expect(server.body).toMatchObject({
        issuer: ISSUER,
        token_endpoint: `${ISSUER}/oauth2/token`,
        registration_endpoint: `${ISSUER}/oauth2/register`,
        revocation_endpoint: `${ISSUER}/oauth2/revoke`,
        code_challenge_methods_supported: ["S256"],
      });
      expect(resource.status).toBe(200);
      expect(resource.body).toMatchObject({
        resource: RESOURCE,
        authorization_servers: [ISSUER],
      });
      expect(
        (yield* send("/.well-known/oauth-authorization-server")).status
      ).toBe(404);
    })
  );

  it.effect("an anonymous or foreign token is refused at /mcp", () =>
    Effect.gen(function* () {
      const send = yield* client;
      for (const token of [undefined, "avz_at_workspace", "avl_at_unknown"]) {
        const refused = yield* toolsList(send, token);
        expect(refused.status).toBe(401);
        expect(refused.headers.get("www-authenticate")).toBe(
          `Bearer resource_metadata="${API}/.well-known/oauth-protected-resource/mcp"`
        );
      }
    })
  );

  it.effect(
    "registers, exchanges, refreshes and revokes in the ledger tables only",
    () =>
      Effect.gen(function* () {
        const send = yield* client;
        const jar = yield* signIn(send, "flow@ledger.test");
        const clientId = yield* register(send);
        expect(
          yield* rowCount("ledger.oauth_client", "client_id", clientId)
        ).toBe(1);
        expect(
          yield* rowCount("public.oauth_client", "client_id", clientId)
        ).toBe(0);

        const issued = yield* exchange(
          send,
          clientId,
          yield* authorize(send, jar, clientId)
        );
        expect(issued.status).toBe(200);
        const { access_token: access, refresh_token: refreshToken } =
          issued.body;
        expect(access).toStartWith("avl_at_");
        expect(refreshToken).toStartWith("avl_rt_");
        expect(
          yield* rowCount("ledger.oauth_access_token", "client_id", clientId)
        ).toBe(1);
        expect(
          yield* rowCount("public.oauth_access_token", "client_id", clientId)
        ).toBe(0);
        expect((yield* toolsList(send, access)).body).toEqual({
          jsonrpc: "2.0",
          id: 1,
          result: { tools: [] },
        });

        const revoked = yield* send(
          "/api/auth/oauth2/revoke",
          form({
            token: access,
            token_type_hint: "access_token",
            client_id: clientId,
          })
        );
        expect(revoked.status).toBe(200);
        expect((yield* toolsList(send, access)).status).toBe(401);

        const rotated = yield* refresh(send, clientId, refreshToken);
        expect(rotated.status).toBe(200);
        expect(rotated.body.refresh_token).not.toBe(refreshToken);
        const next = rotated.body.access_token as string;
        expect((yield* toolsList(send, next)).status).toBe(200);

        const reused = yield* refresh(send, clientId, refreshToken);
        expect(reused.status).toBe(400);
        expect(reused.body.error).toBe("invalid_grant");
        expect((yield* toolsList(send, next)).status).toBe(401);
      })
  );

  it.effect(
    "a token request needs this issuer's resource and a fresh code",
    () =>
      Effect.gen(function* () {
        const send = yield* client;
        const jar = yield* signIn(send, "resource@ledger.test");
        const clientId = yield* register(send);

        for (const [resource, error] of [
          [null, "invalid_target"],
          [WORKSPACE_RESOURCE, "invalid_request"],
        ] as const) {
          const refused = yield* exchange(
            send,
            clientId,
            yield* authorize(send, jar, clientId),
            resource
          );
          expect(refused.status).toBe(400);
          expect(refused.body.error).toBe(error);
        }

        const grant = yield* authorize(send, jar, clientId);
        expect((yield* exchange(send, clientId, grant)).status).toBe(200);
        const replayed = yield* exchange(send, clientId, grant);
        expect(replayed.status).toBe(401);
        expect(replayed.body.error).toBe("invalid_grant");

        const unknown = yield* exchange(
          send,
          "workspace-client",
          yield* authorize(send, jar, clientId)
        );
        expect(unknown.status).toBe(401);
        expect(unknown.body.error).toBe("invalid_client");
      })
  );
});
