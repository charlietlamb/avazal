import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { mailEvent } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { Context, Effect, Layer, Option, Redacted } from "effect";
import { decodeJwt, exportPKCS8, generateKeyPair } from "jose";
import { GmailPullConfig, GmailPullLive } from "../../src/worker/gmail-pull";
import {
  accountState,
  connect,
  events,
  WorkerHarness,
} from "../worker/worker-harness";

interface PubSubFakeShape {
  readonly acked: string[];
  readonly assertions: string[];
  readonly bearers: string[];
  readonly publish: (notification: object) => void;
  readonly publishRaw: (data: string) => void;
}

class PubSubFake extends Context.Tag("PubSubFake")<
  PubSubFake,
  PubSubFakeShape
>() {}

const PubSubFakeLive = Layer.scopedContext(
  Effect.gen(function* () {
    const pending: string[] = [];
    const state: PubSubFakeShape = {
      publish: (notification) => pending.push(JSON.stringify(notification)),
      publishRaw: (data) => pending.push(data),
      acked: [],
      assertions: [],
      bearers: [],
    };
    const server = yield* Effect.acquireRelease(
      Effect.sync(() =>
        Bun.serve({
          hostname: "127.0.0.1",
          port: 0,
          fetch: async (request) => {
            const url = new URL(request.url);
            if (url.pathname === "/token") {
              const form = new URLSearchParams(await request.text());
              state.assertions.push(form.get("assertion") ?? "");
              return Response.json({
                access_token: "pubsub-token",
                expires_in: 3600,
              });
            }
            state.bearers.push(request.headers.get("authorization") ?? "");
            if (url.pathname.endsWith(":acknowledge")) {
              const body = (await request.json()) as { ackIds: string[] };
              state.acked.push(...body.ackIds);
              return Response.json({});
            }
            await Bun.sleep(100);
            const batch = pending.splice(0);
            return Response.json({
              receivedMessages: batch.map((data, index) => ({
                ackId: `ack-${state.acked.length + index + 1}`,
                message: { data: Buffer.from(data).toString("base64") },
              })),
            });
          },
        })
      ),
      (server) => Effect.promise(() => server.stop(true))
    );
    const baseUrl = `http://127.0.0.1:${server.port}`;
    const { privateKey } = yield* Effect.promise(() =>
      generateKeyPair("RS256", { extractable: true })
    );
    const privateKeyPem = yield* Effect.promise(() => exportPKCS8(privateKey));
    const credentials = Redacted.make(
      JSON.stringify({
        client_email: "gmail-pull@avazal-dev.iam.gserviceaccount.com",
        private_key: privateKeyPem,
        token_uri: `${baseUrl}/token`,
      })
    );
    return Context.make(PubSubFake, state).pipe(
      Context.add(
        GmailPullConfig,
        Option.some({
          subscription: "projects/avazal-dev/subscriptions/gmail-pull",
          credentials,
          apiUrl: baseUrl,
        })
      )
    );
  })
);

const Harness = GmailPullLive.pipe(
  Layer.provideMerge(PubSubFakeLive),
  Layer.provideMerge(WorkerHarness)
);

it.live(Harness, 60_000)("gmail-pull subscriber", (it) => {
  it.effect("turns a pulled Gmail notification into a synced message", () =>
    Effect.gen(function* () {
      const fake = yield* GmailFake;
      const pubsub = yield* PubSubFake;
      const accountId = yield* connect("pull");
      yield* eventually(
        accountState(accountId),
        (state) => state?.status === "Live"
      );
      const before = yield* events(accountId);

      const arrived = yield* fake.deliver({
        from: "pubsub@example.com",
        subject: "Via pull",
        text: "Body",
      });
      pubsub.publish({
        emailAddress: "owner@example.com",
        historyId: arrived.historyId,
      });
      const after = yield* eventually(
        events(accountId),
        (rows) => rows.length === before.length + 2
      );
      yield* eventually(
        Effect.sync(() => pubsub.acked.length),
        (count) => count === 1
      );

      expect(after.slice(before.length).map((row) => row.type)).toEqual([
        "message.synced",
        "message.ready",
      ]);
      expect(pubsub.acked).toEqual(["ack-1"]);
      expect(new Set(pubsub.bearers)).toEqual(new Set(["Bearer pubsub-token"]));
      expect(decodeJwt(pubsub.assertions[0] ?? "")).toMatchObject({
        iss: "gmail-pull@avazal-dev.iam.gserviceaccount.com",
        scope: "https://www.googleapis.com/auth/pubsub",
      });
    })
  );

  it.effect("acks an undecodable notification without syncing anything", () =>
    Effect.gen(function* () {
      const pubsub = yield* PubSubFake;
      const db = yield* Database;
      const allEvents = Effect.promise(() =>
        db.select({ seq: mailEvent.seq }).from(mailEvent)
      );
      const before = yield* allEvents;
      const ackedBefore = pubsub.acked.length;

      pubsub.publishRaw("not json");
      yield* eventually(
        Effect.sync(() => pubsub.acked.length),
        (count) => count === ackedBefore + 1
      );

      expect(yield* allEvents).toEqual(before);
    })
  );
});
