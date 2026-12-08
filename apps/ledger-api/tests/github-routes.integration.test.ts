import { expect } from "bun:test";
import { createHmac, generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { DEFAULT_GITHUB_SCOPE } from "@avazal/ledger/schema/github-scope";
import { personOf } from "@avazal/ledger/schema/person-of";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { ConfigProvider, Effect, Layer, Schedule } from "effect";
import { LedgerAuthLive } from "../src/auth/ledger-auth";
import { LedgerAccountsConfigLive } from "../src/config";
import {
  client,
  Harness,
  json,
  providerReturn,
  workspaceSession,
} from "./support/harness";

const KEY = generateKeyPairSync("rsa", { modulusLength: 2048 })
  .privateKey.export({ format: "pem", type: "pkcs8" })
  .toString();
const SECRET = "fixture-github-webhook-secret";
const INSTALLATION = "123456";
const ALL_REPOSITORIES = "123457";
const PERSONAL = "123458";
const OWNER = 67_890;
const REPO = 101;
const ADDED_REPO = 102;
const PUSHED_AT = "2026-12-01T09:00:00Z";
const granted = new Set([REPO, ADDED_REPO]);
const push = JSON.parse(
  readFileSync(
    new URL(
      "../../../packages/ledger/tests/sources/github/fixtures/push.json",
      import.meta.url
    ),
    "utf8"
  )
);

const fake = async (request: Request) => {
  const { pathname } = new URL(request.url);
  switch (pathname) {
    case "/login/oauth/access_token": {
      const code = new URLSearchParams(await request.text()).get("code");
      return Response.json({ access_token: code });
    }
    case "/app/installations/654321":
      return Response.json({
        app_id: 42,
        account: { id: OWNER, slug: "example-enterprise" },
        repository_selection: "selected",
        suspended_at: null,
      });
    case `/app/installations/${INSTALLATION}`:
    case `/app/installations/${ALL_REPOSITORIES}`:
    case `/app/installations/${PERSONAL}`:
      return Response.json({
        app_id: 42,
        account: {
          id: OWNER,
          login: "example",
          type: pathname.endsWith(PERSONAL) ? "User" : "Organization",
        },
        repository_selection: pathname.endsWith(ALL_REPOSITORIES)
          ? "all"
          : "selected",
        suspended_at: null,
      });
    case "/user": {
      const owner =
        request.headers.get("authorization") === "Bearer fixture-code";
      return Response.json({
        id: owner ? OWNER : OWNER + 1,
        login: owner ? "example" : "someone-else",
      });
    }
    case "/user/memberships/orgs/example": {
      const token = request.headers.get("authorization");
      if (token === "Bearer members-forbidden") {
        return new Response(null, { status: 403 });
      }
      return Response.json({
        role: token === "Bearer repo-reader" ? "member" : "admin",
        state: token === "Bearer pending-owner" ? "pending" : "active",
        organization: {
          id: token === "Bearer other-owner" ? OWNER + 1 : OWNER,
        },
      });
    }
    case "/user/installations/654321/repositories":
    case `/user/installations/${PERSONAL}/repositories`:
    case `/user/installations/${ALL_REPOSITORIES}/repositories`:
    case `/user/installations/${INSTALLATION}/repositories`: {
      const token = request.headers.get("authorization");
      if (
        ![
          "Bearer updated-scope",
          "Bearer fixture-code",
          "Bearer repo-reader",
          "Bearer pending-owner",
          "Bearer members-forbidden",
          "Bearer other-owner",
        ].some((fixture) => fixture === token)
      ) {
        return new Response(null, { status: 403 });
      }
      const repositories = (
        token === "Bearer updated-scope" ? [REPO, ADDED_REPO] : [REPO]
      ).map((id) => ({ id }));
      return Response.json({ total_count: repositories.length, repositories });
    }
    case `/app/installations/${INSTALLATION}/access_tokens`:
      return Response.json({ token: "fixture-installation-token" });
    case "/installation/repositories": {
      const repositories = [
        { id: REPO, name: "avazal", pushed_at: PUSHED_AT },
        { id: ADDED_REPO, name: "infra", pushed_at: null },
      ].filter(({ id }) => granted.has(id));
      return Response.json({ total_count: repositories.length, repositories });
    }
    default:
      return new Response(null, { status: 404 });
  }
};

const githubClient = Effect.gen(function* () {
  const server = yield* Effect.acquireRelease(
    Effect.sync(() =>
      Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: fake })
    ),
    (running) => Effect.promise(() => running.stop(true))
  );
  const config = ConfigProvider.fromMap(
    new Map(
      Object.entries({
        GITHUB_APP_ID: "42",
        GITHUB_APP_SLUG: "fixture",
        GITHUB_APP_PRIVATE_KEY: KEY,
        GITHUB_WEBHOOK_SECRET: SECRET,
        GITHUB_API_ORIGIN: server.url.origin,
        LEDGER_GITHUB_WEB_ORIGIN: server.url.origin,
        LEDGER_GITHUB_CLIENT_ID: "fixture-client",
        LEDGER_GITHUB_CLIENT_SECRET: "fixture-client-secret",
        LEDGER_SITE_ORIGIN: "https://www.avazal.com",
      })
    )
  );
  return yield* Effect.configProviderWith((base) =>
    Effect.withConfigProvider(
      Effect.provide(
        client,
        LedgerAuthLive.pipe(Layer.provide(LedgerAccountsConfigLive))
      ),
      ConfigProvider.orElse(config, () => base)
    )
  );
});

const setup = (state: string, id = INSTALLATION) =>
  `/api/ledger/github/setup?state=${state}&installation_id=${id}`;
const CALLBACK = "/api/ledger/auth/oauth2/callback/github-ledger";
const callbackPath = (state: string, result: string) =>
  `${CALLBACK}?state=${state}&${result}`;
const localPath = (url: string) => {
  const { pathname, search } = new URL(url, "https://www.avazal.com");
  return `${pathname}${search}`;
};
const nextState = (url: string | null) =>
  new URL(url ?? "").searchParams.get("state") ?? "";
const notice = (action: string) => ({
  action,
  installation: { id: Number(INSTALLATION) },
});
const event = (id = REPO, owner = OWNER) => ({
  ...push,
  ...notice(""),
  repository: { ...push.repository, id, owner: { id: owner } },
});
const signed = (
  eventName: string,
  id: string,
  payload: object,
  key = SECRET
) => {
  const body = JSON.stringify(payload);
  return {
    method: "POST",
    headers: {
      "x-github-event": eventName,
      "x-github-delivery": id,
      "x-hub-signature-256": `sha256=${createHmac("sha256", key).update(body).digest("hex")}`,
    },
    body,
  };
};

it.live(Harness, 120_000)("Ledger GitHub connector", (test) => {
  test.effect("refuses a webhook body over 1 MB, sized or chunked", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const send = yield* githubClient;
        const huge = signed("push", "gh-huge", { pad: "a".repeat(1_100_000) });
        const sized = yield* send("/github/events", huge);
        const chunked = yield* send("/github/events", {
          ...huge,
          body: new Blob([huge.body]).stream(),
          duplex: "half",
        } as RequestInit);
        expect([sized.status, chunked.status]).toEqual([413, 413]);
      })
    )
  );

  test.effect(
    "binds an exact browser session and verified repository grant, ingests once, and stops on revocation",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const send = yield* githubClient;
          const org = yield* workspaceSession("github-owner@ledger.test");
          const other = yield* workspaceSession("github-other@ledger.test");
          const db = yield* LedgerDatabase;
          const call = (operation: string, body: object, cookie = org.cookie) =>
            send(`/v1/${operation}`, json(body), cookie);
          const start = (cookie = org.cookie) =>
            Effect.map(
              call("sources.connect", { kind: "github" }, cookie),
              (response) => nextState(response.body.url)
            );
          const connections = (cookie = org.cookie) =>
            Effect.map(
              call("sources.list", { kind: "github" }, cookie),
              ({ body }) =>
                body.items
                  .filter(
                    (item: { github: { via: string } }) =>
                      item.github.via === "app"
                  )
                  .map(
                    (item: {
                      id: string;
                      status: string;
                      lastEvent?: object;
                      github: object;
                    }) => ({
                      id: item.id,
                      status: item.status,
                      lastEvent: item.lastEvent,
                      ...item.github,
                    })
                  )
            );
          const sourceOf = Effect.map(
            connections(),
            (rows) => rows[0]?.id ?? "src_missing"
          );
          const reverify = (cookie = org.cookie) =>
            Effect.flatMap(sourceOf, (id) =>
              call("sources.connect", { kind: "github", id }, cookie)
            );
          const navigate = (path: string, cookie = org.cookie) =>
            Effect.map(send(path, providerReturn, cookie), (response) => {
              expect(response.status, JSON.stringify(response.body)).toBe(302);
              return response.headers.get("location");
            });
          const authorize = (url: string, cookie = org.cookie) =>
            Effect.map(
              send(localPath(url), providerReturn, cookie),
              (response) => {
                expect(response.status, JSON.stringify(response.body)).toBe(
                  302
                );
                const location = new URL(
                  response.headers.get("location") ?? ""
                );
                expect(location.pathname).toBe("/login/oauth/authorize");
                expect(location.searchParams.get("code_challenge_method")).toBe(
                  "S256"
                );
                expect(
                  new URL(location.searchParams.get("redirect_uri") ?? "")
                    .pathname
                ).toBe(CALLBACK);
                return {
                  state: location.searchParams.get("state") ?? "",
                  cookie: response.headers
                    .getSetCookie()
                    .map((set) => set.split(";")[0])
                    .join("; "),
                };
              }
            );
          const callback = (
            pending: { readonly state: string; readonly cookie: string },
            result = "code=fixture-code",
            session = org.cookie
          ) =>
            Effect.flatMap(
              navigate(
                callbackPath(pending.state, result),
                `${session}; ${pending.cookie}`
              ),
              (location) => {
                const url = new URL(location ?? "");
                return url.pathname === "/api/ledger/github/setup"
                  ? navigate(`${url.pathname}${url.search}`, session)
                  : Effect.succeed(location);
              }
            );
          const status = connections;
          const finish = (
            id = INSTALLATION,
            cookie = org.cookie,
            code = "fixture-code"
          ) =>
            Effect.gen(function* () {
              const pending = yield* authorize(
                setup(yield* start(cookie), id),
                cookie
              );
              return yield* callback(pending, `code=${code}`, cookie);
            });
          const identities = (orgId: string) =>
            Effect.map(
              Effect.promise(() =>
                db.execute(sql`
        select i.actor, i.person_id, i.tier, i.applied, l.method, l.decided_by
        from ledger.identities i
        join ledger.identity_log l on l.org_id = i.org_id and l.seq = i.seq
        where i.org_id = ${orgId} and i.until_seq is null`)
              ),
              (result) => result.rows
            );
          const verified = (userId: string) => [
            {
              actor: "github:user:example",
              person_id: personOf(userId),
              tier: "verified",
              applied: true,
              method: "github-account",
              decided_by: null,
            },
          ];
          const linkedTokens = () =>
            Effect.map(
              Effect.promise(() =>
                db.execute(sql`select id from ledger.account`)
              ),
              (result) => result.rows
            );

          const member = yield* workspaceSession("github-member@ledger.test", {
            orgId: org.orgId,
            role: "member",
          });
          expect(
            (yield* call("sources.connect", { kind: "github" }, member.cookie))
              .body._tag
          ).toBe("AdminRequired");

          const legacy = yield* send(
            "/v1/sources.create",
            json({ name: "Legacy GitHub", kind: "github" }),
            org.cookie
          );
          expect(legacy.status).toBe(201);
          const legacyCall = (
            action: string,
            patch: object,
            cookie = org.cookie
          ) =>
            send(
              `/v1/sources.${action}`,
              json({ id: legacy.body.id, ...patch }),
              cookie
            );

          const awaiting = yield* start();
          expect(
            yield* navigate(
              `/api/ledger/github/setup?state=${awaiting}&setup_action=request`
            )
          ).toEndWith("?github=approval");
          expect(yield* navigate(setup(awaiting))).toEndWith("?github=failed");
          const expired = yield* start();
          yield* Effect.promise(() =>
            db.execute(sql`update ledger.github_install_intents
        set expires_at = now() - interval '1 second' where org_id = ${org.orgId}`)
          );
          expect(yield* navigate(setup(expired))).toEndWith("?github=failed");

          const cancelled = yield* authorize(setup(yield* start()));
          expect(yield* callback(cancelled, "error=access_denied")).toEndWith(
            "?github=cancelled"
          );
          expect(yield* callback(cancelled)).toEndWith("?github=failed");
          expect(yield* linkedTokens()).toEqual([]);

          const state = yield* start();
          expect(
            yield* navigate(setup(state, INSTALLATION), other.cookie)
          ).toEndWith("?github=failed");
          expect(yield* navigate(setup(`ledger_${"a".repeat(43)}`))).toEndWith(
            "?github=failed"
          );

          const step = yield* authorize(setup(state));
          expect(yield* navigate(setup(state))).toEndWith("?github=failed");
          expect(
            yield* callback(step, "code=fixture-code", other.cookie)
          ).toEndWith("?github=failed");
          expect(yield* finish("999999")).toEndWith("?github=failed");
          expect(yield* finish("654321")).toEndWith("?github=failed");
          for (const [installation, code] of [
            [INSTALLATION, "repo-reader"],
            [ALL_REPOSITORIES, "repo-reader"],
            [INSTALLATION, "pending-owner"],
            [INSTALLATION, "members-forbidden"],
            [INSTALLATION, "other-owner"],
            [PERSONAL, "repo-reader"],
          ]) {
            expect(yield* finish(installation, org.cookie, code)).toEndWith(
              "?github=owner"
            );
          }
          expect(yield* status()).toEqual([]);
          expect(yield* finish(PERSONAL, other.cookie)).toContain(
            "?github=connected&source=src_"
          );
          expect(yield* status(other.cookie)).toMatchObject([
            { installationId: PERSONAL, repositories: 1, status: "waiting" },
          ]);
          expect(yield* identities(other.orgId)).toEqual(
            verified(other.userId)
          );
          expect(yield* identities(org.orgId)).toEqual([]);
          expect(yield* callback(step)).toContain(
            "?github=connected&source=src_"
          );
          expect(yield* identities(org.orgId)).toEqual(verified(org.userId));
          expect(yield* linkedTokens()).toEqual([]);
          expect(yield* callback(step)).toEndWith("?github=failed");
          expect(yield* finish(INSTALLATION, other.cookie)).toEndWith(
            "?github=conflict"
          );
          expect(yield* status(other.cookie)).toMatchObject([
            { installationId: PERSONAL, repositories: 1, status: "waiting" },
          ]);
          expect(yield* finish()).toContain("?github=connected&source=src_");
          expect(yield* status()).toMatchObject([
            {
              repositories: 1,
              status: "waiting",
              manageUrl: `https://github.com/organizations/example/settings/installations/${INSTALLATION}`,
            },
          ]);

          const overlapping = yield* send(
            "/v1/sources.create",
            json({ name: "Overlapping GitHub", kind: "github" }),
            org.cookie
          );
          expect([overlapping.status, overlapping.body._tag]).toEqual([
            409,
            "GithubAppActive",
          ]);
          expect((yield* legacyCall("update", { enabled: true })).status).toBe(
            409
          );
          expect((yield* legacyCall("remove", {}, other.cookie)).status).toBe(
            404
          );
          expect((yield* legacyCall("remove", {})).body).toEqual({
            id: legacy.body.id,
          });
          expect((yield* legacyCall("update", {})).status).toBe(404);

          const deliver = (
            repo = REPO,
            owner = OWNER,
            id = "one",
            key = SECRET
          ) =>
            send("/github/events", signed("push", id, event(repo, owner), key));
          expect((yield* deliver(REPO, OWNER, "forged", "wrong")).status).toBe(
            401
          );
          expect((yield* deliver(999)).status).toBe(202);
          expect((yield* deliver(REPO, 999)).status).toBe(202);
          expect((yield* deliver()).status).toBe(202);
          expect((yield* deliver(REPO, OWNER, "rewritten-id")).status).toBe(
            202
          );
          const [live] = yield* status().pipe(
            Effect.filterOrFail((rows) => rows[0]?.status === "live"),
            Effect.retry(Schedule.spaced("100 millis")),
            Effect.timeout("15 seconds"),
            Effect.orDie
          );
          expect(live.lastEvent).toMatchObject({
            at: expect.any(String),
            title: expect.any(String),
          });

          const deliveries = () =>
            Effect.map(
              Effect.promise(() =>
                db.execute(sql`
        select key_scope from ledger.deliveries where org_id = ${org.orgId}`)
              ),
              (result) => result.rows
            );
          expect(yield* deliveries()).toHaveLength(1);
          expect((yield* deliveries())[0]?.key_scope).toEndWith(`:${REPO}`);
          yield* Effect.promise(() =>
            db.execute(sql`update ledger.deliveries
        set state = 'leased', lease_token = 'in-flight', lease_until = now() + interval '1 hour'
        where org_id = ${org.orgId}`)
          );
          expect(
            (yield* send(
              "/github/events",
              signed("installation_repositories", "remove", {
                ...notice("removed"),
                repositories_removed: [{ id: REPO }],
              })
            )).status
          ).toBe(202);
          expect(yield* status()).toMatchObject([
            { repositories: 0, status: "paused" },
          ]);
          const { rows: leases } = yield* Effect.promise(() =>
            db.execute(sql`
        select state, reason, lease_token from ledger.deliveries where org_id = ${org.orgId}`)
          );
          expect(leases).toEqual([
            { state: "failed", reason: "stale_generation", lease_token: null },
          ]);
          expect((yield* deliver()).status).toBe(202);
          expect(yield* deliveries()).toHaveLength(1);
          expect((yield* reverify(member.cookie)).status).toBe(403);
          expect((yield* reverify(other.cookie)).status).toBe(404);
          expect(
            yield* callback(
              yield* authorize((yield* reverify()).body.url),
              "code=repo-reader"
            )
          ).toEndWith("?github=owner");
          expect(yield* status()).toMatchObject([
            { repositories: 0, status: "paused" },
          ]);
          const refreshed = yield* reverify();
          expect(refreshed.status).toBe(200);
          expect(refreshed.body.url).toStartWith(
            "https://www.avazal.com/api/ledger/github/setup?state=ledger_"
          );
          const refresh = yield* authorize(refreshed.body.url);
          expect(
            yield* callback(refresh, "code=updated-scope", other.cookie)
          ).toEndWith("?github=failed");
          expect(yield* callback(refresh, "code=updated-scope")).toContain(
            "?github=connected&source=src_"
          );
          expect(yield* callback(refresh, "code=updated-scope")).toEndWith(
            "?github=failed"
          );
          expect(yield* status()).toMatchObject([
            { installationId: INSTALLATION, repositories: 0, status: "paused" },
          ]);
          const sourceId = yield* sourceOf;
          const repos = (cookie = org.cookie) =>
            call("targets.list", { sourceId }, cookie);
          const save = (chosen: readonly number[], cookie = org.cookie) =>
            call("targets.set", { sourceId, ids: chosen.map(String) }, cookie);
          expect((yield* repos()).body).toEqual({
            items: [
              {
                id: String(REPO),
                name: "avazal",
                recorded: false,
                pushedAt: PUSHED_AT,
              },
              { id: String(ADDED_REPO), name: "infra", recorded: false },
            ],
            nextCursor: null,
          });
          expect((yield* repos(member.cookie)).status).toBe(200);
          expect((yield* repos(other.cookie)).status).toBe(404);
          const orgRepos = (id: string, cookie: string) =>
            call("targets.list", { sourceId: id, organization: true }, cookie);
          expect((yield* orgRepos(sourceId, org.cookie)).status).toBe(200);
          expect((yield* orgRepos(sourceId, member.cookie)).body._tag).toBe(
            "AdminRequired"
          );
          expect((yield* orgRepos(sourceId, other.cookie)).body._tag).toBe(
            "SourceNotFound"
          );
          const orphan = "src_github_orphan";
          yield* Effect.promise(() =>
            db.execute(sql`insert into ledger.sources
              (org_id, id, kind, name, created_by, granted_at, created_at)
              values (${org.orgId}, ${orphan}, 'github_app', 'Orphan', ${org.userId}, now(), now())`)
          );
          expect((yield* orgRepos(orphan, member.cookie)).body._tag).toBe(
            "SourceNotFound"
          );
          expect((yield* save([REPO], member.cookie)).body._tag).toBe(
            "AdminRequired"
          );
          expect((yield* save([REPO], other.cookie)).status).toBe(404);
          expect((yield* save([REPO, 999])).body._tag).toBe("NotChoosable");
          expect((yield* save([REPO, ADDED_REPO])).status).toBe(200);
          expect((yield* save([REPO, REPO])).status).toBe(200);
          expect((yield* save([REPO])).status).toBe(200);
          expect(
            (yield* repos()).body.items.map(
              (item: { readonly recorded: boolean }) => item.recorded
            )
          ).toEqual([true, false]);
          expect((yield* save([REPO, ADDED_REPO])).status).toBe(200);
          expect(yield* status()).toMatchObject([
            { installationId: INSTALLATION, repositories: 2, status: "live" },
          ]);

          const update = `installation_id=${INSTALLATION}&setup_action=update`;
          const updateSetup = `/api/ledger/github/setup?${update}`;
          expect(yield* navigate(updateSetup, other.cookie)).toEndWith(
            "/sources?github=failed"
          );
          expect(yield* navigate(updateSetup, member.cookie)).toEndWith(
            "/sources?github=failed"
          );
          expect(yield* navigate(updateSetup, "")).toEndWith(
            `/sources?installation=${INSTALLATION}`
          );
          expect(yield* status()).toMatchObject([{ repositories: 2 }]);
          granted.delete(ADDED_REPO);
          expect(
            yield* navigate(`${CALLBACK}?code=ignored&${update}`)
          ).toEndWith("/sources?github=updated");
          expect(yield* status()).toMatchObject([
            { repositories: 1, status: "live" },
          ]);
          granted.add(ADDED_REPO);
          const added = (selection: string) =>
            send(
              "/github/events",
              signed("installation_repositories", `added-${selection}`, {
                ...notice("added"),
                repository_selection: selection,
                repositories_added: [{ id: ADDED_REPO }],
                repositories_removed: [],
              })
            );
          expect((yield* added("all")).status).toBe(202);
          expect(yield* status()).toMatchObject([{ repositories: 1 }]);
          expect((yield* added("selected")).status).toBe(202);
          expect(yield* status()).toMatchObject([{ repositories: 2 }]);
          const setScope = (scope: object, cookie = org.cookie) =>
            call("sources.update", { id: sourceId, scope }, cookie);
          const scope = () =>
            Effect.map(
              call("sources.get", { id: sourceId }),
              ({ body }) => body.github.scope
            );
          expect(yield* scope()).toEqual(DEFAULT_GITHUB_SCOPE);
          expect(
            (yield* setScope(DEFAULT_GITHUB_SCOPE, member.cookie)).status
          ).toBe(403);
          expect(
            (yield* setScope(DEFAULT_GITHUB_SCOPE, other.cookie)).status
          ).toBe(404);
          expect((yield* setScope({ recordNew: "yes" })).status).toBe(400);
          const created = (repo: number, id: string) =>
            send(
              "/github/events",
              signed("repository", id, {
                ...notice("created"),
                repository: { id: repo, owner: { id: OWNER } },
              })
            );
          expect((yield* created(103, "created-103")).status).toBe(202);
          expect(yield* status()).toMatchObject([{ repositories: 3 }]);
          const quiet = { ...DEFAULT_GITHUB_SCOPE, recordNew: false };
          expect((yield* setScope(quiet)).body.github.scope).toEqual(quiet);
          expect(yield* scope()).toEqual(quiet);
          expect((yield* created(104, "created-104")).status).toBe(202);
          expect(yield* status()).toMatchObject([{ repositories: 3 }]);
          expect((yield* save([REPO, ADDED_REPO])).status).toBe(200);

          const staleRefresh = yield* authorize((yield* reverify()).body.url);
          const disconnect = (cookie = org.cookie) =>
            call("sources.disconnect", { id: sourceId }, cookie);
          expect((yield* disconnect(other.cookie)).status).toBe(404);
          expect((yield* disconnect(member.cookie)).status).toBe(403);
          expect((yield* disconnect()).body).toEqual({ id: sourceId });
          expect(yield* status()).toMatchObject([{ status: "disconnected" }]);
          expect((yield* repos()).body._tag).toBe("SourceNotFound");
          expect(yield* callback(staleRefresh)).toEndWith("?github=failed");
          expect((yield* deliver(ADDED_REPO)).status).toBe(202);
          expect(yield* deliveries()).toHaveLength(1);
          const history = yield* send(
            "/v1/events.search",
            json({}),
            org.cookie
          );
          expect(history.body.items.length).toBeGreaterThan(0);

          const reconnect = yield* reverify();
          expect(reconnect.status).toBe(200);
          expect(
            yield* callback(yield* authorize(reconnect.body.url))
          ).toContain("?github=connected&source=src_");
          expect(yield* linkedTokens()).toEqual([]);
          for (const [action, expected, repositories] of [
            ["suspend", "paused", 1],
            ["unsuspend", "live", 1],
            ["suspend", "paused", 1],
            ["deleted", "revoked", 0],
          ] as const) {
            expect(
              (yield* send(
                "/github/events",
                signed("installation", action, {
                  ...notice(action),
                  updated_at: `${expected}-${repositories}-${action}-${Math.random()}`,
                })
              )).status
            ).toBe(202);
            expect(yield* status()).toMatchObject([
              { repositories, status: expected },
            ]);
            expect((yield* deliver()).status).toBe(202);
            expect(yield* deliveries()).toHaveLength(1);
          }
        })
      )
  );
});
