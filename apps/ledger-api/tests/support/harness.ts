import { expect } from "bun:test";
import { createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { member } from "@avazal/accounts/tables/members";
import { organization } from "@avazal/accounts/tables/organizations";
import { session } from "@avazal/accounts/tables/sessions";
import { user } from "@avazal/accounts/tables/users";
import { KeyUnavailable } from "@avazal/crypto/errors";
import { KeyProvider } from "@avazal/crypto/keys/key-provider";
import { MemoryKeyProviderLive } from "@avazal/crypto/keys/memory-key-provider";
import { cryptoWithProvider } from "@avazal/crypto/layers";
import { isLedgerScope, type KeyScope } from "@avazal/crypto/scopes/scope";
import { DatabaseActivityLive } from "@avazal/db-client/database-activity";
import { DatabaseConfig } from "@avazal/db-client/database-config";
import { GmailFeedNone } from "@avazal/ledger/sources/gmail/gmail-feed";
import { TestDatabaseConfig } from "@avazal/testing/test-database-config";
import { HttpApp } from "@effect/platform";
import { getCookieCache } from "better-auth/cookies";
import { makeSignature } from "better-auth/crypto";
import { sql } from "drizzle-orm";
import { ConfigProvider, Effect, Layer, Redacted } from "effect";
import { LedgerAuth } from "../../src/auth/ledger-auth";
import { ledgerApiLayer } from "../../src/ledger-api-live";
import { makeRouter } from "../../src/router";
import { Admin, AuthTables } from "./auth-tables";

export const SITE = "http://www.localhost:3105";
export const API = "http://api.localhost:3200";
export const MCP = "/mcp";
export const RESOURCE_METADATA_PATH =
  "/.well-known/oauth-protected-resource/mcp";
export const RESOURCE_METADATA = `${API}${RESOURCE_METADATA_PATH}`;
export const SECRET = "test-secret-at-least-32-characters-long";
export const SLACK_SIGNING_SECRET = "slack-signing-secret-for-tests";
export const AGENT_TOKEN = "agent-token-for-tests";
const DAY_MS = 86_400_000;
export const RUNTIME_ROLE = "ledger_runtime";
const RUNTIME_PASSWORD = "ledger-runtime-test";
export const MIGRATOR_ROLE = "ledger_migrator";
const runtimeGrants = readFileSync(
  new URL("../../sql/ledger-runtime.sql", import.meta.url),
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

const ungranted = (scope: KeyScope) =>
  Effect.fail(
    new KeyUnavailable({
      reason: `${scope} is outside the ledger grant`,
      cause: null,
    })
  );

const ledgerGrantOnly = (provider: Layer.Layer<KeyProvider>) =>
  Layer.effect(
    KeyProvider,
    Effect.map(KeyProvider, (memory) =>
      KeyProvider.of({
        generate: (scope) =>
          isLedgerScope(scope) ? memory.generate(scope) : ungranted(scope),
        unwrap: (scope, masterKeyId, wrapped) =>
          isLedgerScope(scope)
            ? memory.unwrap(scope, masterKeyId, wrapped)
            : ungranted(scope),
      })
    )
  ).pipe(Layer.provide(provider));

export const harnessWithSetup = <R, E>(
  provider: Layer.Layer<KeyProvider>,
  setup: Layer.Layer<R, E, DatabaseConfig>,
  fallback = ConfigProvider.fromEnv()
) =>
  ledgerApiLayer(
    Layer.merge(RuntimeRole, DatabaseActivityLive),
    cryptoWithProvider(ledgerGrantOnly(provider))
  ).pipe(
    Layer.provideMerge(GmailFeedNone),
    Layer.provideMerge(Layer.scope),
    Layer.provideMerge(setup),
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
            ["API_URL", API],
            ["LEDGER_CURSOR_KEY", "test-cursor-key"],
            ["LEDGER_SWEEP_SECONDS", "1"],
            ["SLACK_CLIENT_ID", "slack-client"],
            ["SLACK_CLIENT_SECRET", "slack-client-secret"],
            ["SLACK_SIGNING_SECRET", SLACK_SIGNING_SECRET],
            ["LEDGER_AGENT_TOKEN", AGENT_TOKEN],
          ])
        ).pipe(ConfigProvider.orElse(() => fallback))
      )
    )
  );

export const harnessWith = (provider: Layer.Layer<KeyProvider>) =>
  harnessWithSetup(provider, Layer.empty);

export const Harness = harnessWith(MemoryKeyProviderLive);

const GITHUB_NAVIGATION =
  /^\/api\/ledger\/(github\/setup|linear\/(connect|setup)|auth\/oauth2\/callback\/(github|linear)-ledger)(\?|$)/;

interface Sent {
  readonly body: ReturnType<typeof JSON.parse>;
  readonly headers: Headers;
  readonly status: number;
}

export const client = Effect.gen(function* () {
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
      if (!GITHUB_NAVIGATION.test(path)) {
        expect(response.headers.getSetCookie(), path).toEqual([]);
      }
      const text = await response.text();
      return {
        status: response.status,
        headers: response.headers,
        body: text.startsWith("{") ? JSON.parse(text) : text,
      };
    });
});

export type Send = Effect.Effect.Success<typeof client>;

export const json = (body: unknown, headers: Record<string, string> = {}) => ({
  method: "POST",
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});

export const providerReturn = {
  headers: {
    "sec-fetch-dest": "document",
    "sec-fetch-mode": "cors",
    "sec-fetch-site": "cross-site",
  },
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

export const workspaceSession = (
  email: string,
  joining?: { readonly orgId: string; readonly role: "admin" | "member" }
) =>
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
        activeOrganizationId: joining?.orgId ?? `org_${id}`,
        createdAt: created,
        updatedAt: created,
        expiresAt: new Date(created.getTime() + 30 * DAY_MS),
      },
    };
    const names = yield* Effect.promise(async () => {
      await admin.insert(user).values(rows.user);
      if (joining === undefined) {
        await admin.insert(organization).values({
          id: `org_${id}`,
          name: "Ledger Test",
          slug: `ledger-${id}`,
          createdAt: created,
        });
      }
      await admin.insert(member).values({
        id: `member_${id}`,
        organizationId: rows.session.activeOrganizationId,
        userId: `user_${id}`,
        role: joining?.role ?? "owner",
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
      orgId: rows.session.activeOrganizationId,
    };
  });
