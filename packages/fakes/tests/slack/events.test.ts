import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { SlackFake } from "../../src/slack/slack-fake";
import { run } from "./support";

interface Received {
  readonly body: string;
  readonly headers: Record<string, string | null>;
}

const receiver = Effect.acquireRelease(
  Effect.sync(() => {
    const received: Received[] = [];
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch: async (request) => {
        received.push({
          body: await request.text(),
          headers: Object.fromEntries(
            [
              "traceparent",
              "x-slack-request-timestamp",
              "x-slack-signature",
              "x-slack-retry-num",
              "x-slack-retry-reason",
            ].map((name) => [name, request.headers.get(name)])
          ),
        });
        return new Response("ok");
      },
    });
    return { received, server, url: `http://127.0.0.1:${server.port}/events` };
  }),
  ({ server }) => Effect.promise(() => server.stop(true))
);

const TRACE_ID = /^[0-9a-f]{32}$/;
const SIGNATURE = /^v0=[0-9a-f]{64}$/;

const nextFrame = (socket: WebSocket) =>
  new Promise<unknown>((resolve) => {
    socket.addEventListener(
      "message",
      (message) => resolve(JSON.parse(String(message.data))),
      { once: true }
    );
  });

describe("SlackFake event delivery", () => {
  test("posts signed envelopes to the webhook and re-sends duplicates with retry headers", () =>
    run(
      Effect.scoped(
        Effect.gen(function* () {
          const fake = yield* SlackFake;
          const webhook = yield* receiver;
          yield* fake.grantToken("U0BOB");
          yield* fake.deliverTo(webhook.url, "shh-signing-secret");
          const posted = yield* fake.post({
            channel: "C0GENERAL",
            user: "U0ALICE",
            text: "Ship it",
          });
          const duplicate = yield* fake.deliver(posted.envelope, {
            retryNum: 1,
          });
          const [first, retry] = webhook.received;

          const { delivery } = posted;
          expect(webhook.received.length).toBe(2);
          if (
            delivery?.transport !== "webhook" ||
            delivery.status === "unreachable" ||
            duplicate.transport !== "webhook"
          ) {
            throw new Error("Missing webhook acknowledgment");
          }
          expect(delivery.status).toBe(200);
          expect(duplicate.status).toBe(200);
          expect(delivery.traceId).toMatch(TRACE_ID);
          expect(duplicate.traceId).not.toBe(delivery.traceId);
          expect(delivery.ackAt).toBeGreaterThanOrEqual(delivery.sentAt);
          expect(first?.headers).toEqual({
            traceparent: expect.stringMatching(
              new RegExp(`^00-${delivery.traceId}-[0-9a-f]{16}-01$`)
            ),
            "x-slack-request-timestamp": "0",
            "x-slack-signature": expect.stringMatching(SIGNATURE),
            "x-slack-retry-num": null,
            "x-slack-retry-reason": null,
          });
          expect([
            retry?.headers["x-slack-retry-num"],
            retry?.headers["x-slack-retry-reason"],
            retry?.body === first?.body,
          ]).toEqual(["1", "http_timeout", true]);
          const delivered = JSON.parse(first?.body ?? "{}");
          expect({
            ...delivered,
            event: {
              type: delivered.event.type,
              channel: delivered.event.channel,
              channel_type: delivered.event.channel_type,
              text: delivered.event.text,
              ts: delivered.event.ts,
              event_ts: delivered.event.event_ts,
            },
          }).toEqual({
            token: "fake-verification-token",
            team_id: "T0FAKE",
            api_app_id: "A0FAKEAPP",
            event: {
              type: "message",
              channel: "C0GENERAL",
              channel_type: "channel",
              text: "Ship it",
              ts: "0.000009",
              event_ts: "0.000009",
            },
            type: "event_callback",
            event_id: "Ev0FAKE00000010",
            event_time: 0,
            authorizations: [
              {
                enterprise_id: null,
                team_id: "T0FAKE",
                user_id: "U0BOB",
                is_bot: false,
                is_enterprise_install: false,
              },
            ],
            is_ext_shared_channel: false,
            event_context: "4-fake-10",
          });
        })
      )
    ));

  test("socket mode says hello, pushes events_api envelopes and records acks", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const opened = yield* Effect.promise(async () => {
          const response = await fetch(`${fake.apiUrl}/apps.connections.open`, {
            method: "POST",
            headers: { authorization: "Bearer xapp-1-A0FAKEAPP-fake" },
          });
          return response.json();
        });
        const socket = new WebSocket(opened.url);
        const hello = yield* Effect.promise(() => nextFrame(socket));
        const pushedFrame = nextFrame(socket);
        const pushed = yield* fake.pushEvent(
          { type: "emoji_changed", subtype: "add", name: "shipit" },
          ["U0ALICE"]
        );
        const frame = yield* Effect.promise(() => pushedFrame);
        socket.send(
          JSON.stringify({
            envelope_id: "00000000-0000-4000-8000-000000000001",
          })
        );
        const closed = new Promise<unknown>((resolve) => {
          socket.addEventListener("message", (message) =>
            resolve(JSON.parse(String(message.data)))
          );
        });
        yield* Effect.promise(() => Bun.sleep(20));
        const acks = yield* fake.acks();
        yield* fake.disconnectSocket();
        const disconnect = yield* Effect.promise(() => closed);

        expect(hello).toEqual({
          type: "hello",
          num_connections: 1,
          debug_info: {
            host: "slack-fake",
            build_number: 1,
            approximate_connection_time: 18_060,
          },
          connection_info: { app_id: "A0FAKEAPP" },
        });
        expect(pushed.delivery).toEqual({
          transport: "socket",
          envelopeId: "00000000-0000-4000-8000-000000000001",
        });
        expect(frame).toEqual({
          type: "events_api",
          envelope_id: "00000000-0000-4000-8000-000000000001",
          payload: pushed.envelope,
          accepts_response_payload: false,
          retry_attempt: 0,
          retry_reason: "",
        });
        expect(acks).toEqual(["00000000-0000-4000-8000-000000000001"]);
        expect(disconnect).toEqual({
          type: "disconnect",
          reason: "refresh_requested",
          debug_info: { host: "slack-fake" },
        });
      })
    ));
});
