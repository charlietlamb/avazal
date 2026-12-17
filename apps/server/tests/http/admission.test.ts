import { describe, expect, test } from "bun:test";
import { type Duration, Effect, Option, Tracer } from "effect";
import { makeAdmission } from "../../src/http/admission";
import { withRetryAfter } from "../../src/http/retry-after";

const SIDEBAR = "http://localhost/v1/chat/sidebar";

const admitted = (wait: Duration.DurationInput) =>
  Effect.runSync(
    Effect.gen(function* () {
      const { admit, drainRejected } = yield* makeAdmission({
        running: 1,
        queued: 1,
        wait,
      });
      const { promise: released, resolve: release } =
        Promise.withResolvers<void>();
      const fetch = withRetryAfter(
        admit(async (request) => {
          if (new URL(request.url).pathname === "/v1/chat/sidebar") {
            await released;
          }
          return new Response("done");
        })
      );
      return {
        fetch,
        release: () => release(),
        rejected: () => Effect.runSync(drainRejected),
      };
    })
  );

describe("admission", () => {
  test("queues past the running limit and sheds past the queue with Retry-After", async () => {
    const { fetch, release, rejected } = admitted("10 seconds");
    const running = fetch(new Request(SIDEBAR));
    const queued = fetch(new Request(SIDEBAR));
    const shed = await fetch(new Request(SIDEBAR));
    expect(shed.status).toBe(503);
    expect(shed.headers.get("retry-after")).toBe("5");
    expect(await shed.json()).toEqual({ error: "Server busy" });
    release();
    expect((await running).status).toBe(200);
    expect((await queued).status).toBe(200);
    expect(rejected()).toBe(1);
    expect(rejected()).toBe(0);
  });

  test("a queued request gives up with 503 once the wait runs out", async () => {
    const { fetch, release } = admitted("20 millis");
    const running = fetch(new Request(SIDEBAR));
    expect((await fetch(new Request(SIDEBAR))).status).toBe(503);
    release();
    expect((await running).status).toBe(200);
    expect((await fetch(new Request(SIDEBAR))).status).toBe(200);
  });

  test("slack event acks keep their own lane while requests are full", async () => {
    const { fetch, release, rejected } = admitted("10 seconds");
    const busy = [fetch(new Request(SIDEBAR)), fetch(new Request(SIDEBAR))];
    const acks = await Promise.all(
      Array.from({ length: 20 }, () =>
        fetch(
          new Request("http://localhost/webhooks/slack/events", {
            method: "POST",
          })
        )
      )
    );
    expect(acks.every((ack) => ack.status === 200)).toBe(true);
    expect((await fetch(new Request(SIDEBAR))).status).toBe(503);
    release();
    await Promise.all(busy);
    expect(rejected()).toBe(1);
  });

  test("health checks skip a full gate", async () => {
    const { fetch, release, rejected } = admitted("10 seconds");
    const busy = [fetch(new Request(SIDEBAR)), fetch(new Request(SIDEBAR))];
    expect((await fetch(new Request("http://localhost/healthz"))).status).toBe(
      200
    );
    expect(
      (await fetch(new Request("http://localhost/v1/health"))).status
    ).toBe(200);
    release();
    await Promise.all(busy);
    expect(rejected()).toBe(0);
  });
});

test("traces the Slack admission wait separately from response readiness", async () => {
  const spans: Tracer.Span[] = [];
  const traceId = "abcdef0123456789abcdef0123456789";
  const request = new Request("http://localhost/webhooks/slack/events", {
    method: "POST",
    headers: { traceparent: `00-${traceId}-0123456789abcdef-01` },
  });
  const response = await Effect.runPromise(
    Effect.gen(function* () {
      const tracer = yield* Effect.tracer;
      const { admit } = yield* makeAdmission().pipe(
        Effect.withTracer(
          Tracer.make({
            ...tracer,
            span: (...args) => {
              const span = tracer.span(...args);
              spans.push(span);
              return span;
            },
          })
        )
      );
      return yield* Effect.promise(() =>
        admit(async () => new Response("ok"))(request)
      );
    })
  );
  expect(response.status).toBe(200);
  const ready = spans.find(({ name }) => name === "SlackWebhook.ackReady");
  const admitted = spans.find(({ name }) => name === "SlackWebhook.admitted");
  expect(ready?.traceId).toBe(traceId);
  expect(admitted && Option.getOrUndefined(admitted.parent)?.spanId).toBe(
    ready?.spanId
  );
  expect(ready?.status._tag).toBe("Ended");
});
