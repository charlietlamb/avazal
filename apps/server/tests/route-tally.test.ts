import { expect, test } from "bun:test";
import { Effect } from "effect";
import { makeAdmission } from "../src/http/admission";
import { withRetryAfter } from "../src/http/retry-after";
import { routeOf } from "../src/observability/route-label";
import {
  RouteTally,
  RouteTallyLive,
  summarizeRoutes,
} from "../src/observability/route-tally";

const request = (path: string, method = "GET") =>
  new Request(`http://localhost${path}`, { method });

const tallyForTest = () =>
  Effect.runSync(Effect.provide(RouteTally, RouteTallyLive));

const onError = () => new Response(null, { status: 500 });

test("uses known templates and a fixed fallback without echoing input", () => {
  expect(routeOf("GET", "/v1/documents/synthetic-slug")).toBe(
    "GET /v1/documents/:id"
  );
  expect(routeOf("HEAD", "/v1/documents/synthetic-slug")).toBe(
    "HEAD /v1/documents/:id"
  );
  expect(routeOf("GET", "/v1/documents")).toBe("GET /v1/documents");
  expect(routeOf("POST", "/workspace/v1/documents.get")).toBe(
    "POST /workspace/v1/documents.get"
  );
  expect(routeOf("POST", "/webhooks/slack/events")).toBe(
    "POST /webhooks/slack/events"
  );
  expect(routeOf("GET", "/api/auth/callback/synthetic")).toBe("/api/auth/*");
  expect(routeOf("POST", "/workspace/v1/synthetic.action")).toBe("other");
  expect(routeOf("GET", "/v1/documents/%zz")).toBe("other");
  expect(routeOf("POST", "/healthz")).toBe("POST /healthz");
  expect(routeOf("PUT", "/workspace/mcp")).toBe("PUT /workspace/mcp");
  expect(routeOf("GET", "/HEALTHZ")).toBe("other");
  expect(routeOf("GET", "/healthz/")).toBe("other");
  expect(routeOf("GET", "/V1/documents")).toBe("other");
  expect(routeOf("GET", "/api/auth/get-session")).toBe(
    "GET /api/auth/get-session"
  );
  expect(routeOf("constructor", "/v1/documents")).toBe("other");
});

test("keeps all observed routes while preserving the legacy top eight", async () => {
  const tally = tallyForTest();
  const fetch = tally.measure(async () => new Response(), onError);
  const paths = [
    "/v1/chat/sidebar",
    "/v1/chat/events",
    "/v1/mail/events",
    "/v1/notices/events",
    "/healthz",
    "/healthz/deep",
    "/v1/health",
    "/v1/documents",
    "/v1/documents/synthetic",
    "/workspace/v1/openapi.json",
  ];
  for (const path of paths) {
    await fetch(request(path));
  }
  await fetch(request("/v1/chat/sidebar?synthetic=not-logged"));

  const summary = summarizeRoutes(Effect.runSync(tally.drain));
  expect(summary.requests).toBe(11);
  expect(summary.busiestRoutes.split(", ")).toHaveLength(8);
  expect(summary.busiestRoutes.startsWith("GET /v1/chat/sidebar=2, ")).toBe(
    true
  );
  expect(summary.routeStats).toHaveLength(10);
  expect(summary.routeStats[0]?.statuses).toEqual([[200, 2]]);
  expect(JSON.stringify(summary)).not.toContain("synthetic");
  expect(Effect.runSync(tally.drain).size).toBe(0);
});

test("arbitrary paths and methods cannot grow the fallback cardinality", async () => {
  const tally = tallyForTest();
  const fetch = tally.measure(
    async () => new Response(null, { status: 404 }),
    onError
  );
  for (let index = 0; index < 250; index += 1) {
    await fetch(request(`/unknown/synthetic-${index}`, `SYNTHETIC${index}`));
  }
  const { routeStats } = summarizeRoutes(Effect.runSync(tally.drain));
  expect(routeStats).toHaveLength(1);
  expect(routeStats[0]).toMatchObject({
    route: "other",
    requests: 250,
    statuses: [[404, 250]],
  });
});

test("counts early admission 503s and escaped fetch errors", async () => {
  const tally = tallyForTest();
  const { admit, drainRejected } = Effect.runSync(
    makeAdmission({ running: 1, queued: 0, wait: "5 seconds" })
  );
  const held = Promise.withResolvers<Response>();
  const fetch = tally.measure(
    withRetryAfter(admit(() => held.promise)),
    onError
  );
  const running = fetch(request("/v1/documents/held"));
  const rejected = await fetch(request("/v1/documents/rejected"));
  expect(rejected.status).toBe(503);
  expect(Effect.runSync(drainRejected)).toBe(1);
  held.resolve(new Response(null, { status: 304 }));
  expect((await running).status).toBe(304);
  const failed = tally.measure(
    () => Promise.reject(new Error("synthetic")),
    onError
  );
  expect((await failed(request("/v1/documents/failed"))).status).toBe(500);
  const { routeStats } = summarizeRoutes(Effect.runSync(tally.drain));
  expect(routeStats[0]).toMatchObject({
    route: "GET /v1/documents/:id",
    requests: 3,
    statuses: [
      [503, 1],
      [304, 1],
      [500, 1],
    ],
  });
  expect(routeStats[0]?.headerMs.reduce((sum, count) => sum + count, 0)).toBe(
    3
  );
});

test("records SSE when the response is ready, in the completion window", async () => {
  const tally = tallyForTest();
  const ready = Promise.withResolvers<void>();
  const stream = new ReadableStream({ start: () => undefined });
  const fetch = tally.measure(async () => {
    await ready.promise;
    return new Response(stream, {
      headers: { "content-type": "text/event-stream" },
    });
  }, onError);

  const pending = fetch(request("/v1/chat/events"));
  const arrivals = summarizeRoutes(Effect.runSync(tally.drain));
  expect(arrivals.routeStats[0]).toMatchObject({
    requests: 1,
    responses: 0,
    statuses: [],
  });
  await Bun.sleep(25);
  ready.resolve();
  const response = await pending;
  const completions = summarizeRoutes(Effect.runSync(tally.drain));
  expect(response.body).toBe(stream);
  await response.body?.cancel();
  expect(completions.requests).toBe(0);
  expect(completions.busiestRoutes).toBe("");
  expect(completions.routeStats[0]).toMatchObject({
    route: "GET /v1/chat/events",
    requests: 0,
    responses: 1,
    statuses: [[200, 1]],
  });
  const buckets = completions.routeStats[0]?.headerMs;
  expect(buckets?.slice(0, 2)).toEqual([0, 0]);
  expect(buckets?.slice(2).reduce((sum, count) => sum + count, 0)).toBe(1);
});
