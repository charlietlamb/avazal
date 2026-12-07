import { expect } from "bun:test";
import { createHmac } from "node:crypto";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { personOf } from "@avazal/ledger/schema/person-of";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { ConfigProvider, Effect, Layer, Schedule } from "effect";
import { LedgerAuthLive } from "../src/auth/ledger-auth";
import { LedgerAccountsConfigLive } from "../src/config";
import { Admin } from "./support/auth-tables";
import {
  client,
  Harness,
  json,
  providerReturn,
  workspaceSession,
} from "./support/harness";

const SECRET = "fixture-linear-webhook-secret";
const ORGANIZATION = "6f1c3a52-8f6e-4c43-9e1e-2b8c1f0d4a11";
const VIEWER = "1b0f4a6e-2d6c-4e1a-8f7a-5c2e9d3b7a01";
const ENG = "team-eng";
const OPS = "team-ops";
const CALLBACK = "/api/ledger/auth/oauth2/callback/linear-ledger";
const SETUP = "/api/ledger/linear/setup";

const fake = async (request: Request) => {
  const { pathname } = new URL(request.url);
  if (pathname === "/oauth/token") {
    const code = new URLSearchParams(await request.text()).get("code");
    return Response.json({ access_token: code, token_type: "Bearer" });
  }
  if (pathname === "/graphql") {
    return Response.json({
      data: {
        viewer: { id: VIEWER, name: "Ada" },
        organization: { id: ORGANIZATION, name: "Acme", urlKey: "acme" },
        teams: {
          nodes: [
            { id: ENG, key: "ENG", name: "Engineering", issueCount: 142 },
            { id: OPS, key: "OPS", name: "Operations", issueCount: 9 },
          ],
        },
      },
    });
  }
  return new Response(null, { status: 404 });
};

const linearClient = Effect.gen(function* () {
  const server = yield* Effect.acquireRelease(
    Effect.sync(() =>
      Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: fake })
    ),
    (running) => Effect.promise(() => running.stop(true))
  );
  const config = ConfigProvider.fromMap(
    new Map(
      Object.entries({
        LEDGER_LINEAR_CLIENT_ID: "fixture-client",
        LEDGER_LINEAR_CLIENT_SECRET: "fixture-client-secret",
        LEDGER_LINEAR_WEBHOOK_SECRET: SECRET,
        LEDGER_LINEAR_WEB_ORIGIN: server.url.origin,
        LEDGER_LINEAR_API_ORIGIN: server.url.origin,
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

const issueCreated = {
  action: "create",
  type: "Issue",
  organizationId: ORGANIZATION,
  actor: { id: VIEWER, type: "user", name: "Ada" },
  url: "https://linear.app/acme/issue/ENG-12/fix-checkout",
  data: {
    id: "a9e2c1d4-0000-4000-8000-000000000012",
    identifier: "ENG-12",
    title: "Fix checkout totals",
    createdAt: "2026-12-05T10:00:00.000Z",
    updatedAt: "2026-12-05T10:00:00.000Z",
    state: { name: "Todo", type: "unstarted" },
    teamId: ENG,
    team: { key: "ENG" },
  },
};

const signed = (delivery: string, payload: object, key = SECRET) => {
  const body = JSON.stringify(payload);
  return {
    method: "POST",
    headers: {
      "linear-event": "Issue",
      "linear-delivery": delivery,
      "linear-signature": createHmac("sha256", key).update(body).digest("hex"),
    },
    body,
  };
};

it.live(Harness, 120_000)("Ledger Linear connector", (test) => {
  test.effect("refuses a webhook body over 1 MB, sized or chunked", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const send = yield* linearClient;
        const huge = signed("lin-huge", { pad: "a".repeat(1_100_000) });
        const sized = yield* send("/linear/events", huge);
        const chunked = yield* send("/linear/events", {
          ...huge,
          body: new Blob([huge.body]).stream(),
          duplex: "half",
        } as RequestInit);
        expect([sized.status, chunked.status]).toEqual([413, 413]);
      })
    )
  );

  test.effect(
    "connects through OAuth, asserts the installer's identity and records signed issue events",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const send = yield* linearClient;
          const org = yield* workspaceSession("linear-owner@ledger.test");
          const db = yield* LedgerDatabase;
          const admin = yield* Admin;
          const navigate = (path: string, cookie: string) =>
            Effect.map(send(path, providerReturn, cookie), (response) => {
              expect(response.status, JSON.stringify(response.body)).toBe(302);
              return {
                location: response.headers.get("location") ?? "",
                cookie: response.headers
                  .getSetCookie()
                  .map((set) => set.split(";")[0])
                  .join("; "),
              };
            });
          const status = (cookie = org.cookie) =>
            Effect.map(
              send("/v1/linear/status", json({}), cookie),
              ({ body }) => body
            );

          const member = yield* workspaceSession("linear-member@ledger.test");
          yield* Effect.promise(() =>
            admin.execute(
              sql`update public.member set role = 'member' where user_id = ${member.userId}`
            )
          );
          expect(
            (yield* navigate("/api/ledger/linear/connect", member.cookie))
              .location
          ).toEndWith("/sources?linear=failed");

          const connect = yield* navigate(
            "/api/ledger/linear/connect",
            org.cookie
          );
          const authorize = new URL(connect.location);
          expect(authorize.pathname).toBe("/oauth/authorize");
          expect(authorize.searchParams.get("code_challenge_method")).toBe(
            "S256"
          );
          expect(
            new URL(authorize.searchParams.get("redirect_uri") ?? "").pathname
          ).toBe(CALLBACK);
          const state = authorize.searchParams.get("state") ?? "";

          const returned = yield* navigate(
            `${CALLBACK}?state=${state}&code=fixture-code`,
            `${org.cookie}; ${connect.cookie}`
          );
          const setup = new URL(returned.location);
          expect(setup.pathname).toBe(SETUP);
          expect(
            (yield* navigate(`${setup.pathname}${setup.search}`, org.cookie))
              .location
          ).toBe(
            `https://www.avazal.com/sources?linear=connected&organization=${ORGANIZATION}`
          );

          expect(yield* status()).toEqual({
            configured: true,
            connections: [
              {
                organizationId: ORGANIZATION,
                name: "Acme",
                urlKey: "acme",
                status: "waiting",
              },
            ],
          });
          const teams = (cookie = org.cookie) =>
            send(
              "/v1/sources.linear.teams.list",
              json({ organizationId: ORGANIZATION }),
              cookie
            );
          expect((yield* teams()).body).toEqual({
            items: [
              {
                id: ENG,
                key: "ENG",
                name: "Engineering",
                issueCount: 142,
                selected: false,
              },
              {
                id: OPS,
                key: "OPS",
                name: "Operations",
                issueCount: 9,
                selected: false,
              },
            ],
          });
          const { rows: identities } = yield* Effect.promise(() =>
            db.execute(sql`
            select i.actor, i.person_id, i.tier from ledger.identities i
            where i.org_id = ${org.orgId} and i.until_seq is null`)
          );
          expect(identities).toEqual([
            {
              actor: `linear:user:${VIEWER}`,
              person_id: personOf(org.userId),
              tier: "verified",
            },
          ]);
          const { rows: tokens } = yield* Effect.promise(() =>
            db.execute(
              sql`select id from ledger.account where provider_id = 'linear-ledger'`
            )
          );
          expect(tokens).toEqual([]);

          expect(
            (yield* send(
              "/linear/events",
              signed("forged", issueCreated, "wrong")
            )).status
          ).toBe(401);
          const deliveries = () =>
            Effect.map(
              Effect.promise(() =>
                db.execute(
                  sql`select id from ledger.deliveries where org_id = ${org.orgId}`
                )
              ),
              ({ rows }) => rows
            );
          expect(
            (yield* send("/linear/events", signed("unpicked", issueCreated)))
              .status
          ).toBe(202);
          expect(yield* deliveries()).toHaveLength(0);
          const choose = (teamIds: string[], cookie = org.cookie) =>
            send(
              "/v1/sources.linear.teams.save",
              json({ organizationId: ORGANIZATION, teamIds }),
              cookie
            );
          expect((yield* choose([ENG], member.cookie)).status).toBe(403);
          expect((yield* choose([OPS])).status).toBe(204);
          expect((yield* choose([ENG, "team-unknown"])).status).toBe(204);
          expect(
            (yield* teams()).body.items.map(
              (team: { selected: boolean }) => team.selected
            )
          ).toEqual([true, false]);
          expect(
            (yield* send(
              "/linear/events",
              signed("other-team", {
                ...issueCreated,
                data: {
                  ...issueCreated.data,
                  identifier: "OPS-3",
                  teamId: OPS,
                  team: { key: "OPS" },
                },
              })
            )).status
          ).toBe(202);
          expect(yield* deliveries()).toHaveLength(0);
          expect(
            (yield* send("/linear/events", signed("first", issueCreated)))
              .status
          ).toBe(202);
          expect(
            (yield* send("/linear/events", signed("first", issueCreated)))
              .status
          ).toBe(202);
          yield* status().pipe(
            Effect.filterOrFail(
              (body) => body.connections[0]?.status === "live"
            ),
            Effect.retry(Schedule.spaced("100 millis")),
            Effect.timeout("15 seconds"),
            Effect.orDie
          );
          const { rows: events } = yield* Effect.promise(() =>
            db.execute(sql`
            select type, subject from ledger.events
            where org_id = ${org.orgId} and starts_with(type, 'linear.')`)
          );
          expect(events).toEqual([
            { type: "linear.issue.created", subject: "linear:ENG-12" },
          ]);

          expect(
            (yield* send(
              "/v1/linear/disconnect",
              json({ organizationId: ORGANIZATION }),
              member.cookie
            )).status
          ).toBe(403);
          expect(
            (yield* send(
              "/v1/linear/disconnect",
              json({ organizationId: ORGANIZATION }),
              org.cookie
            )).status
          ).toBe(204);
          expect(
            (yield* send(
              "/linear/events",
              signed("after-disconnect", {
                ...issueCreated,
                data: { ...issueCreated.data, identifier: "ENG-13" },
              })
            )).status
          ).toBe(202);
          expect(yield* deliveries()).toHaveLength(1);
        })
      )
  );
});
