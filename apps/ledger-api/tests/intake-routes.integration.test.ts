import { expect } from "bun:test";
import { createHmac } from "node:crypto";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Duration, Effect, Schedule } from "effect";
import {
  API,
  client,
  Harness,
  json,
  type Send,
  workspaceSession,
} from "./support/harness";

const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";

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
    return { send, keyOf };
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
});
