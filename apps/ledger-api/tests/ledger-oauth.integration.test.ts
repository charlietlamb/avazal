import { expect } from "bun:test";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { member } from "@avazal/accounts/tables/members";
import { organization } from "@avazal/accounts/tables/organizations";
import { session } from "@avazal/accounts/tables/sessions";
import { user } from "@avazal/accounts/tables/users";
import { DatabaseActivityLive } from "@avazal/db-client/database-activity";
import { DatabaseConfig } from "@avazal/db-client/database-config";
import { it } from "@avazal/testing/effect-test";
import { resignContinuation } from "@avazal/testing/oauth-continuation";
import { TestDatabaseConfig } from "@avazal/testing/test-database-config";
import { HttpApp } from "@effect/platform";
import { getCookieCache } from "better-auth/cookies";
import { makeSignature } from "better-auth/crypto";
import { eq, sql } from "drizzle-orm";
import { ConfigProvider, Effect, Layer, Option, Redacted } from "effect";
import { AuthDatabase } from "../src/auth/auth-database";
import { CLIENT_ID_PREFIX, LedgerAuth } from "../src/auth/ledger-auth";
import { AUTH_PATH } from "../src/config";
import { ledgerAuthLayer } from "../src/ledger-api-live";
import { makeRouter } from "../src/router";
import { Admin, AuthTables } from "./support/auth-tables";

const SITE = "http://www.localhost:3105";
const API = "http://ledger.localhost:3200";
const ISSUER = `${SITE}${AUTH_PATH}`;
const RESOURCE = `${API}/mcp`;
const WORKSPACE_RESOURCE = "http://api.localhost:3003/mcp";
const REDIRECT_URI = "http://127.0.0.1:33418/callback";
const SCOPE = "ledger:read offline_access";
const SECRET = "test-secret-at-least-32-characters-long";
const DAY_MS = 86_400_000;
const WORKSPACE_CLIENT_IDS = ["avz_ci_workspace", "LegacyWorkspaceClient"];
const CONTINUATIONS = [
  ["/oauth2/consent", { accept: true, scope: SCOPE }],
  ["/oauth2/consent", { accept: false }],
  ["/oauth2/continue", { postLogin: true }],
] as const;
const RUNTIME_ROLE = "ledger_runtime";
const RUNTIME_PASSWORD = "ledger-runtime-test";
const MIGRATOR_ROLE = "ledger_migrator";
const READABLE = ["member", "organization", "session", "user"];
const runtimeGrants = readFileSync(
  new URL("../sql/ledger-runtime.sql", import.meta.url),
  "utf8"
);

const asRuntimeRole = (url: Redacted.Redacted<string>) => {
  const runtime = new URL(Redacted.value(url));
  runtime.username = RUNTIME_ROLE;
  runtime.password = RUNTIME_PASSWORD;
  return Redacted.make(runtime.toString());
};

const RuntimeRole = Layer.effect(
  DatabaseConfig,
  Effect.gen(function* () {
    const admin = yield* Admin;
    const config = yield* DatabaseConfig;
    yield* Effect.promise(async () => {
      for (const role of [
        `${RUNTIME_ROLE} LOGIN PASSWORD '${RUNTIME_PASSWORD}'`,
        MIGRATOR_ROLE,
      ]) {
        await admin.execute(
          sql.raw(
            `DO $$ BEGIN CREATE ROLE ${role}; EXCEPTION WHEN duplicate_object THEN NULL; END $$`
          )
        );
      }
      await admin.execute(
        sql.raw(`GRANT USAGE, CREATE ON SCHEMA ledger TO ${MIGRATOR_ROLE}`)
      );
      await admin.execute(sql.raw(runtimeGrants));
    });
    return { url: asRuntimeRole(config.url) };
  })
);

const Harness = ledgerAuthLayer(
  Layer.merge(RuntimeRole, DatabaseActivityLive)
).pipe(
  Layer.provideMerge(AuthTables),
  Layer.provideMerge(DatabaseActivityLive),
  Layer.provideMerge(TestDatabaseConfig),
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromMap(
        new Map([
          ["BETTER_AUTH_SECRET", SECRET],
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
  return (path: string, init: RequestInit = {}, cookie?: string) =>
    Effect.promise(async (): Promise<Sent> => {
      const headers = new Headers(init.headers);
      if (cookie) {
        headers.set("cookie", cookie);
      }
      const response = await handler(
        new Request(path.startsWith("http") ? path : `${API}${path}`, {
          redirect: "manual",
          ...init,
          headers,
        })
      );
      expect(response.headers.getSetCookie(), path).toEqual([]);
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

const cachedSession = (data: object) => {
  const expiresAt = Date.now() + 60_000;
  const signature = createHmac("sha256", SECRET)
    .update(JSON.stringify({ ...data, expiresAt }))
    .digest("base64url");
  return Buffer.from(
    JSON.stringify({ session: data, expiresAt, signature })
  ).toString("base64url");
};

const workspaceSession = (email: string) =>
  Effect.gen(function* () {
    const admin = yield* Admin;
    const auth = yield* LedgerAuth;
    const id = randomBytes(6).toString("hex");
    const created = new Date(Date.now() - 2 * DAY_MS);
    const rows = {
      user: {
        id: `user_${id}`,
        name: "Ledger Tester",
        email,
        emailVerified: true,
        createdAt: created,
        updatedAt: created,
      },
      session: {
        id: `session_${id}`,
        token: `token_${id}`,
        userId: `user_${id}`,
        activeOrganizationId: `org_${id}`,
        createdAt: created,
        updatedAt: created,
        expiresAt: new Date(created.getTime() + 30 * DAY_MS),
      },
    };
    const names = yield* Effect.promise(async () => {
      await admin.insert(user).values(rows.user);
      await admin.insert(organization).values({
        id: `org_${id}`,
        name: "Ledger Test",
        slug: `ledger-${id}`,
        createdAt: created,
      });
      await admin.insert(member).values({
        id: `member_${id}`,
        organizationId: `org_${id}`,
        userId: `user_${id}`,
        role: "owner",
        createdAt: created,
      });
      await admin.insert(session).values(rows.session);
      return (await auth.$context).authCookies;
    });
    const signed = yield* Effect.promise(() =>
      makeSignature(rows.session.token, SECRET)
    );
    const tokenCookie = `${names.sessionToken.name}=${encodeURIComponent(`${rows.session.token}.${signed}`)}`;
    const cookie = `${tokenCookie}; ${names.sessionData.name}=${cachedSession({ ...rows, updatedAt: Date.now(), version: "1" })}`;
    const cached = yield* Effect.promise(() =>
      getCookieCache(new Headers({ cookie }), {
        secret: SECRET,
        cookiePrefix: "avazal",
        isSecure: false,
      })
    );
    expect(cached?.user.email).toBe(email);
    return {
      cookie,
      tokenCookie,
      token: rows.session.token,
      userId: rows.user.id,
    };
  });

const authRows = (token: string, userId: string) =>
  Effect.flatMap(Admin, (admin) =>
    Effect.promise(async () => ({
      session: await admin
        .select()
        .from(session)
        .where(eq(session.token, token)),
      user: await admin.select().from(user).where(eq(user.id, userId)),
    }))
  );

const ledgerSession = (cookie: string) =>
  Effect.flatMap(LedgerAuth, (auth) =>
    Effect.promise(() =>
      auth.api.getSession({
        headers: new Headers({ cookie }),
        returnHeaders: true,
      })
    )
  );

const register = (send: Send) =>
  Effect.map(
    send(
      `${AUTH_PATH}/oauth2/register`,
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

const startAuthorize = (send: Send, cookie: string, clientId: string) =>
  Effect.gen(function* () {
    const { challenge, verifier } = pkce();
    const started = yield* send(
      `${AUTH_PATH}/oauth2/authorize?${new URLSearchParams({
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
      cookie
    );
    expect(started.status).toBe(302);
    return { next: new URL(started.headers.get("location") ?? ""), verifier };
  });

const consent = (send: Send, cookie: string, next: URL) =>
  send(
    `${AUTH_PATH}/oauth2/consent`,
    json(
      { accept: true, scope: SCOPE, oauth_query: next.search.slice(1) },
      { origin: SITE }
    ),
    cookie
  );

const authorize = (send: Send, cookie: string, clientId: string) =>
  Effect.gen(function* () {
    const { next, verifier } = yield* startAuthorize(send, cookie, clientId);
    const back =
      next.origin === SITE
        ? new URL((yield* consent(send, cookie, next)).body.url)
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
    `${AUTH_PATH}/oauth2/token`,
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
    `${AUTH_PATH}/oauth2/token`,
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
  Effect.flatMap(Admin, (admin) =>
    Effect.promise(async () => {
      const { rows } = await admin.execute(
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
        `/.well-known/oauth-authorization-server${AUTH_PATH}`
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

  it.effect("has no sign-in, session or account endpoints", () =>
    Effect.gen(function* () {
      const send = yield* client;
      for (const path of [
        "/sign-in/social",
        "/sign-in/email",
        "/sign-up/email",
        "/sign-in/magic-link",
        "/magic-link/verify",
        "/callback/google",
        "/get-session",
        "/sign-out",
        "/update-user",
        "/organization/set-active",
      ]) {
        const absent = yield* send(
          `${AUTH_PATH}${path}`,
          json({ email: "x@ledger.test", provider: "google" }, { origin: SITE })
        );
        expect(absent.status, path).toBe(404);
      }
      expect((yield* send("/api/auth/oauth2/register", json({}))).status).toBe(
        404
      );
    })
  );

  it.effect(
    "reads the Workspace session without refreshing or rewriting it",
    () =>
      Effect.gen(function* () {
        const send = yield* client;
        const { cookie, tokenCookie, token, userId } = yield* workspaceSession(
          "session@ledger.test"
        );
        const before = yield* authRows(token, userId);

        for (const sent of [tokenCookie, cookie]) {
          const read = yield* ledgerSession(sent);
          expect(read.response?.user.email).toBe("session@ledger.test");
          expect(read.headers.getSetCookie()).toEqual([]);
          yield* authorize(send, sent, yield* register(send));
        }

        expect(yield* authRows(token, userId)).toEqual(before);
      })
  );

  it.effect(
    "a Workspace sign-out ends ledger access at once, cached cookie or not",
    () =>
      Effect.gen(function* () {
        const send = yield* client;
        const { cookie, token } = yield* workspaceSession("out@ledger.test");
        const { next } = yield* startAuthorize(
          send,
          cookie,
          yield* register(send)
        );
        yield* Effect.flatMap(Admin, (admin) =>
          Effect.promise(() =>
            admin.delete(session).where(eq(session.token, token))
          )
        );

        expect((yield* consent(send, cookie, next)).status).toBe(401);
        expect((yield* ledgerSession(cookie)).response).toBeNull();
      })
  );

  it.effect(
    "an expired Workspace session is refused and left to the Workspace",
    () =>
      Effect.gen(function* () {
        const send = yield* client;
        const { cookie, token, userId } = yield* workspaceSession(
          "expired@ledger.test"
        );
        const { next } = yield* startAuthorize(
          send,
          cookie,
          yield* register(send)
        );
        yield* Effect.flatMap(Admin, (admin) =>
          Effect.promise(() =>
            admin
              .update(session)
              .set({ expiresAt: new Date(Date.now() - 1000) })
              .where(eq(session.token, token))
          )
        );
        const before = yield* authRows(token, userId);

        expect((yield* consent(send, cookie, next)).status).toBe(401);
        expect(yield* authRows(token, userId)).toEqual(before);
      })
  );

  it.effect(
    "ledger_runtime reads the Workspace auth tables and writes no public table",
    () =>
      Effect.gen(function* () {
        const admin = yield* Admin;
        const runtime = yield* AuthDatabase;
        const { rows } = yield* Effect.promise(() =>
          admin.execute(
            sql`select tablename,
                  has_table_privilege(${RUNTIME_ROLE}, format('public.%I', tablename), 'SELECT') as readable,
                  has_table_privilege(${RUNTIME_ROLE}, format('public.%I', tablename), 'INSERT,UPDATE,DELETE,TRUNCATE') as writable
                from pg_tables where schemaname = 'public'`
          )
        );
        const tables = rows as {
          tablename: string;
          readable: boolean;
          writable: boolean;
        }[];
        expect(tables.length).toBeGreaterThan(READABLE.length);
        expect(tables.filter((table) => table.writable)).toEqual([]);
        expect(
          tables
            .filter((table) => table.readable)
            .map((table) => table.tablename)
            .sort()
        ).toEqual(READABLE);

        const refused = yield* Effect.promise(() =>
          runtime
            .execute(sql`update public.session set updated_at = now()`)
            .then(
              () => Option.none(),
              (error: { cause?: { code?: string } }) =>
                Option.fromNullable(error.cause?.code)
            )
        );
        expect(refused).toEqual(Option.some("42501"));
      })
  );

  it.effect(
    "ledger_runtime can use a table a later ledger migration adds",
    () =>
      Effect.gen(function* () {
        const admin = yield* Admin;
        const runtime = yield* AuthDatabase;
        yield* Effect.promise(() =>
          admin.execute(
            sql.raw(
              `SET ROLE ${MIGRATOR_ROLE}; CREATE TABLE ledger.later (id serial PRIMARY KEY, note text); RESET ROLE`
            )
          )
        );
        const remaining = yield* Effect.promise(async () => {
          await runtime.execute(
            sql`insert into ledger.later (note) values ('a')`
          );
          await runtime.execute(sql`update ledger.later set note = 'b'`);
          const { rows } = await runtime.execute(
            sql`delete from ledger.later returning note`
          );
          return rows;
        });
        expect(remaining).toEqual([{ note: "b" }]);

        const { rows } = yield* Effect.promise(() =>
          admin.execute(
            sql`select name,
                  has_sequence_privilege(${RUNTIME_ROLE}, name, 'USAGE') as usable,
                  has_sequence_privilege(${RUNTIME_ROLE}, name, 'SELECT') as readable
                from unnest(array['ledger.seq', 'ledger.later_id_seq']) as name`
          )
        );
        expect(rows).toEqual([
          { name: "ledger.seq", usable: true, readable: false },
          { name: "ledger.later_id_seq", usable: true, readable: false },
        ]);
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
        const { cookie } = yield* workspaceSession("flow@ledger.test");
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
          yield* authorize(send, cookie, clientId)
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
          `${AUTH_PATH}/oauth2/revoke`,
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
        const { cookie } = yield* workspaceSession("resource@ledger.test");
        const clientId = yield* register(send);

        for (const [resource, error] of [
          [null, "invalid_target"],
          [WORKSPACE_RESOURCE, "invalid_request"],
        ] as const) {
          const refused = yield* exchange(
            send,
            clientId,
            yield* authorize(send, cookie, clientId),
            resource
          );
          expect(refused.status).toBe(400);
          expect(refused.body.error).toBe(error);
        }

        const grant = yield* authorize(send, cookie, clientId);
        expect((yield* exchange(send, clientId, grant)).status).toBe(200);
        const replayed = yield* exchange(send, clientId, grant);
        expect(replayed.status).toBe(401);
        expect(replayed.body.error).toBe("invalid_grant");

        const unknown = yield* exchange(
          send,
          "workspace-client",
          yield* authorize(send, cookie, clientId)
        );
        expect(unknown.status).toBe(401);
        expect(unknown.body.error).toBe("invalid_client");

        const foreign = yield* refresh(send, clientId, "avz_rt_workspace");
        expect(foreign.status).toBe(400);
        expect(foreign.body.error).toBe("invalid_grant");
      })
  );

  it.effect(
    "refuses a Workspace-signed continuation on every continuation POST",
    () =>
      Effect.gen(function* () {
        const send = yield* client;
        const { cookie } = yield* workspaceSession("issuer@ledger.test");
        const clientId = yield* register(send);
        expect(clientId).toStartWith(CLIENT_ID_PREFIX);
        const { next } = yield* startAuthorize(send, cookie, clientId);
        const own = next.search.slice(1);
        expect(resignContinuation(own, SECRET)).toBe(own);

        for (const workspaceClient of WORKSPACE_CLIENT_IDS) {
          const oauth_query = resignContinuation(own, SECRET, {
            client_id: workspaceClient,
          });
          for (const [path, body] of CONTINUATIONS) {
            const refused = yield* send(
              `${AUTH_PATH}${path}`,
              json({ ...body, oauth_query }, { origin: SITE }),
              cookie
            );
            expect(refused.status, path).toBe(400);
            expect(refused.body.error, path).toBe("invalid_issuer");
          }
        }

        const allowed = yield* consent(send, cookie, next);
        expect(allowed.status).toBe(200);
        expect(new URL(allowed.body.url).searchParams.get("code")).toBeTruthy();
      })
  );
});
