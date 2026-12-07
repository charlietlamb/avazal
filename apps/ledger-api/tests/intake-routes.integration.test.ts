import { expect } from "bun:test";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { signBody } from "@avazal/crypto/webhooks/slack-v0";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { it } from "@avazal/testing/effect-test";
import { HttpApp } from "@effect/platform";
import { sql } from "drizzle-orm";
import { Duration, Effect, Schedule } from "effect";
import { LedgerApiConfig } from "../src/config";
import { routeLedger } from "../src/ledger-mount";
import { makeRouter } from "../src/router";
import { Admin } from "./support/auth-tables";
import {
  API,
  API_HOST,
  client,
  Harness,
  json,
  type Send,
  SLACK_SIGNING_SECRET,
  workspaceSession,
} from "./support/harness";

const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
const LEGACY = "https://ledger.avazal.com";

const mapping = {
  version: "v1",
  each: "$.items",
  slot: "$.id",
  eventKey: "deploy:{$.id}",
  type: "deploy.finished",
  subject: "service:{$root.service}",
  title: "Deployed {$.sha}",
  data: "$",
};

const push = JSON.parse(
  readFileSync(
    new URL(
      "../../../packages/ledger/tests/sources/github/fixtures/push.json",
      import.meta.url
    ),
    "utf8"
  )
);

const signed = (body: unknown, id: string, secret = SECRET) => {
  const text = JSON.stringify(body);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac(
    "sha256",
    Buffer.from(secret.replace("whsec_", ""), "base64")
  )
    .update(`${id}.${timestamp}.${text}`)
    .digest("base64");
  return {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "webhook-id": id,
      "webhook-timestamp": timestamp,
      "webhook-signature": `v1,${signature}`,
    },
    body: text,
  };
};

const withKey = (send: Send, key: string) => (name: string, body: object) =>
  send(`/v1/${name}`, json(body, { authorization: `Bearer ${key}` }));

const signedIn = (email: string) =>
  Effect.gen(function* () {
    const send = yield* client;
    const session = yield* workspaceSession(email);
    const keyOf = (scopes: readonly string[]) =>
      Effect.map(
        send(
          "/v1/keys.create",
          json({ name: "intake", scopes }),
          session.cookie
        ),
        (created) => {
          expect(created.status).toBe(200);
          return withKey(send, created.body.secret);
        }
      );
    return { send, keyOf, ...session };
  });

const settled = <A>(poll: Effect.Effect<A>, done: (value: A) => boolean) =>
  poll.pipe(
    Effect.filterOrFail(done, () => new Error("not yet")),
    Effect.retry(Schedule.spaced(Duration.millis(100))),
    Effect.timeoutFail({
      duration: Duration.seconds(15),
      onTimeout: () => new Error("never settled"),
    }),
    Effect.orDie
  );

it.live(Harness, 120_000)("intake routes", (it) => {
  it.effect(
    "sources are managed through the ledger api and reported with this api's webhook url",
    () =>
      Effect.gen(function* () {
        const { keyOf } = yield* signedIn("sources@ledger.test");
        const writer = yield* keyOf(["ledger:read", "ledger:write"]);
        const created = yield* writer("sources.create", {
          name: "Deploys",
          kind: "webhook",
          mapping,
        });
        expect(created.status).toBe(201);
        expect(created.body.secret).toBeString();
        expect(created.body.webhook.url).toBe(
          `${API}/webhooks/in/${created.body.id}`
        );
        const listed = yield* writer("sources.list", {});
        expect(
          listed.body.items.map((item: { id: string }) => item.id)
        ).toEqual([created.body.id]);
        const catalog = yield* writer("sources.catalog", {});
        expect(catalog.status).toBe(200);

        const reader = yield* keyOf(["ledger:read"]);
        expect((yield* reader("sources.list", {})).status).toBe(200);
        const refused = yield* reader("sources.create", {
          name: "Nope",
          kind: "webhook",
        });
        expect([refused.status, refused.body._tag]).toEqual([
          403,
          "ScopeRequired",
        ]);
      })
  );

  it.effect(
    "the webhook door takes a signed delivery and the running worker maps it into an event",
    () =>
      Effect.gen(function* () {
        const { send, keyOf } = yield* signedIn("door@ledger.test");
        const writer = yield* keyOf(["ledger:read", "ledger:write"]);
        const { body } = yield* writer("sources.create", {
          name: "Deploys",
          kind: "webhook",
          mapping,
          secret: SECRET,
        });
        const path = `/webhooks/in/${body.id}`;
        const payload = { service: "api", items: [{ id: "d1", sha: "abc" }] };

        const accepted = yield* send(path, signed(payload, "msg_1"));
        expect(accepted.status).toBe(202);
        expect(accepted.body.deliveryId).toBeString();

        const forged = yield* send(
          path,
          signed(payload, "msg_2", "whsec_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")
        );
        expect(forged.status).toBe(401);
        const unknown = yield* send(
          "/webhooks/in/src_missing",
          signed(payload, "msg_3")
        );
        expect(unknown.status).toBe(404);

        const delivery = yield* settled(
          Effect.map(
            writer("deliveries.list", { sourceId: body.id }),
            (listed) => listed.body.items[0]
          ),
          (item) => item?.state === "done"
        );
        expect(delivery.eventIds).toHaveLength(1);
      })
  );

  it.effect(
    "the running sweeper dead-letters a delivery whose lease ran out on its last attempt",
    () =>
      Effect.gen(function* () {
        const { send, keyOf } = yield* signedIn("sweeper@ledger.test");
        const writer = yield* keyOf(["ledger:read", "ledger:write"]);
        const { body } = yield* writer("sources.create", {
          name: "Deploys",
          kind: "webhook",
          mapping,
          secret: SECRET,
        });
        const accepted = yield* send(
          `/webhooks/in/${body.id}`,
          signed({ service: "api", items: [{ id: "d1", sha: "abc" }] }, "m")
        );
        const id = accepted.body.deliveryId;
        const list = Effect.map(
          writer("deliveries.list", { sourceId: body.id }),
          (listed) => listed.body.items[0]
        );
        yield* settled(list, (item) => item?.state === "done");
        const db = yield* LedgerDatabase;
        yield* Effect.promise(() =>
          db.execute(
            sql`update ledger.deliveries set state = 'leased', attempts = 5, lease_token = 'stale', lease_until = now() - interval '1 hour' where id = ${id}`
          )
        );
        const swept = yield* settled(list, (item) => item?.state === "failed");
        expect(swept.reason).toBe("attempts");
      })
  );

  it.effect(
    "removes a manual GitHub webhook with its deliveries, events and in-flight work",
    () =>
      Effect.gen(function* () {
        const { send, keyOf, cookie, userId } =
          yield* signedIn("github@ledger.test");
        const reader = yield* keyOf(["ledger:read"]);
        const admin = yield* Admin;
        yield* Effect.promise(() =>
          admin.execute(
            sql`update public.member set role = 'member' where user_id = ${userId}`
          )
        );
        const writer = yield* keyOf(["ledger:read", "ledger:write"]);
        const created = yield* writer("sources.create", {
          name: "acme/shop",
          kind: "github",
        });
        expect(created.status).toBe(201);
        const path = `/webhooks/in/${created.body.id}`;
        const body = JSON.stringify(push);
        const delivery = (signature: string, id = "manual-before-removal") => ({
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-github-event": "push",
            "x-github-delivery": id,
            "x-hub-signature-256": signature,
          },
          body,
        });
        const forged = yield* send(path, delivery("sha256=00"));
        expect(forged.status).toBe(401);
        const signature = `sha256=${createHmac("sha256", created.body.secret).update(body).digest("hex")}`;
        const accepted = yield* send(path, delivery(signature));
        expect(accepted.status).toBe(202);
        const mapped = yield* settled(
          Effect.map(
            writer("deliveries.list", { sourceId: created.body.id }),
            (listed) => listed.body.items[0]
          ),
          (item) => item?.state === "done"
        );
        expect(mapped.eventIds).toHaveLength(push.commits.length);
        const ref = { id: created.body.id };
        expect((yield* reader("sources.remove", ref)).status).toBe(403);
        const foreign = yield* signedIn("foreign-github@ledger.test");
        const foreignWriter = yield* foreign.keyOf(["ledger:write"]);
        expect((yield* foreignWriter("sources.remove", ref)).status).toBe(404);
        const db = yield* LedgerDatabase;
        yield* Effect.promise(() =>
          db.execute(sql`insert into ledger.deliveries (
          org_id, id, source_id, key_scope, generation, received_at, state, lease_token, lease_until
        ) select org_id, 'leased_before_removal', source_id, key_scope, generation, now(),
          'leased', 'in-flight', now() + interval '1 hour'
        from ledger.deliveries where id = ${accepted.body.deliveryId}`)
        );
        const removed = yield* send("/v1/sources.remove", json(ref), cookie);
        expect([removed.status, removed.body]).toEqual([200, ref]);
        expect((yield* writer("sources.get", ref)).status).toBe(404);
        expect((yield* writer("sources.list", {})).body.items).toEqual([]);
        expect(
          (yield* writer("deliveries.list", { sourceId: created.body.id }))
            .status
        ).toBe(404);
        expect((yield* writer("events.search", {})).body.items).toEqual([]);
        const eventIds = sql.join(
          mapped.eventIds.map((id: string) => sql`${id}`),
          sql`, `
        );
        const left = yield* Effect.promise(() =>
          db.execute(sql`select
            (select count(*) from ledger.events where source_id = ${created.body.id})
            + (select count(*) from ledger.deliveries where source_id = ${created.body.id})
            + (select count(*) from ledger.dedupe where source_id = ${created.body.id})
            + (select count(*) from ledger.batches where source_id = ${created.body.id})
            + (select count(*) from ledger.current_versions where event_id in (${eventIds}))
            + (select count(*) from ledger.match_queue where event_id in (${eventIds}))
            + (select count(*) from ledger.sources where id = ${created.body.id})
            + (select count(*) from ledger.data_keys where scope like ${`%:${created.body.id}%`} and wrapped_key is not null) as rows`)
        );
        expect(Number(left.rows[0]?.rows)).toBe(0);
        const late = yield* send(
          path,
          delivery(signature, "manual-after-removal")
        );
        expect(late.status).toBe(404);
        expect(
          (yield* send("/v1/sources.remove", json(ref), cookie)).status
        ).toBe(404);
      })
  );

  it.effect(
    "slack events, install start and oauth callback are mounted on the router",
    () =>
      Effect.gen(function* () {
        const send = yield* client;
        const slackPost = (path: string, body: string, signature?: string) => {
          const timestamp = String(Math.floor(Date.now() / 1000));
          return send(path, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-slack-request-timestamp": timestamp,
              "x-slack-signature":
                signature ??
                signBody(SLACK_SIGNING_SECRET, timestamp, Buffer.from(body)),
            },
            body,
          });
        };
        const verification = JSON.stringify({
          type: "url_verification",
          challenge: "abc",
        });
        const challenged = yield* slackPost(
          "/webhooks/slack/events",
          verification
        );
        expect([challenged.status, challenged.body]).toEqual([
          200,
          { challenge: "abc" },
        ]);
        const forged = yield* slackPost(
          "/webhooks/slack/events",
          verification,
          "v0=00"
        );
        expect(forged.status).toBe(401);
        const interaction = yield* slackPost(
          "/webhooks/slack/interactions",
          "payload=%7B%7D",
          "v0=00"
        );
        expect(interaction.status).toBe(404);
        const install = yield* send(
          "/v1/sources.connect",
          json({ kind: "slack" })
        );
        expect([install.status, install.body._tag]).toEqual([
          401,
          "KeyRequired",
        ]);
        const callback = yield* send(
          "/api/ledger/slack/callback?code=c&state=nope"
        );
        expect([callback.status, callback.headers.get("location")]).toEqual([
          302,
          "https://www.avazal.com/sources?slack=failed",
        ]);
        const anonymous = yield* send(
          "/v1/targets.list",
          json({ sourceId: "src_missing" })
        );
        expect(anonymous.status).toBe(401);
        const { keyOf } = yield* signedIn("slack-routes@ledger.test");
        const reader = yield* keyOf(["ledger:read"]);
        const missing = yield* reader("targets.list", {
          sourceId: "src_missing",
        });
        expect([missing.status, missing.body._tag]).toEqual([
          404,
          "SourceNotFound",
        ]);
        const connect = yield* reader("sources.connect", { kind: "slack" });
        expect([connect.status, connect.body._tag]).toEqual([
          403,
          "PersonRequired",
        ]);
      })
  );

  it.effect(
    "webhook doors answer under /ledger on the API host and on the legacy host, never on the bare API host",
    () =>
      Effect.gen(function* () {
        const { keyOf } = yield* signedIn("mount@ledger.test");
        const writer = yield* keyOf(["ledger:read", "ledger:write"]);
        const { body } = yield* writer("sources.create", {
          name: "Deploys",
          kind: "webhook",
          mapping,
          secret: SECRET,
        });
        const handle = HttpApp.toWebHandlerRuntime(
          yield* Effect.runtime<never>()
        )(yield* makeRouter);
        const route = routeLedger(yield* LedgerApiConfig, handle);
        const status = (url: string, init: RequestInit) =>
          Effect.promise(
            async () => (await route(new Request(url, init)))?.status
          );
        const payload = { service: "api", items: [{ id: "m1", sha: "abc" }] };
        const door = `/webhooks/in/${body.id}`;
        const slack = { method: "POST", body: "{}" };
        for (const [host, id] of [
          [API, "msg_new"],
          [LEGACY, "msg_legacy"],
        ] as const) {
          expect(yield* status(`${host}${door}`, signed(payload, id))).toBe(
            202
          );
          expect(yield* status(`${host}/webhooks/slack/events`, slack)).toBe(
            401
          );
        }
        expect(
          yield* status(`${API_HOST}${door}`, signed(payload, "msg_bare"))
        ).toBeUndefined();
      })
  );
});
