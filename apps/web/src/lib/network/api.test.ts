import { afterEach, expect, spyOn, test } from "bun:test";
import { ApiError, request } from "@/lib/network/api";
import { connectivity } from "@/lib/network/connectivity";

const realFetch = globalThis.fetch;
const realNow = Date.now;
const HEALTH = "/v1/health";
const elapsed = { ms: 0 };

spyOn(Date, "now").mockImplementation(() => realNow() + elapsed.ms);

afterEach(() => {
  globalThis.fetch = realFetch;
  connectivity.reached();
  elapsed.ms += 60_000;
});

const busy = (headers: HeadersInit = { "retry-after": "1" }) =>
  Response.json({ error: "Server busy" }, { status: 503, headers });

type Answer = Response | Error;

const serve = (answers: Answer[], health: Answer[] = []) => {
  const calls: RequestInit[] = [];
  const probes: RequestInit[] = [];
  globalThis.fetch = ((path: string, init: RequestInit) => {
    const probing = path === HEALTH;
    (probing ? probes : calls).push(init);
    const next = (probing ? health : answers).shift() ?? busy();
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  }) as typeof fetch;
  return { calls, probes };
};

const WRITE = { method: "POST", body: "{}" };

test("a shed request waits for Retry-After and tries again", async () => {
  const { calls } = serve([busy(), Response.json({ ok: true })]);
  const started = performance.now();
  const response = await request("/v1/chat/sidebar");
  expect(await response.json()).toEqual({ ok: true });
  expect(calls).toHaveLength(2);
  expect(performance.now() - started).toBeGreaterThanOrEqual(990);
  expect(calls[0]?.cache).toBe("no-cache");
});

test("shed clients spread their retries over half the Retry-After window instead of returning together", async () => {
  const random = spyOn(Math, "random").mockReturnValue(1);
  serve([busy(), Response.json({ ok: true })]);
  const started = performance.now();
  await request("/v1/chat/sidebar");
  random.mockRestore();
  expect(performance.now() - started).toBeGreaterThanOrEqual(1490);
});

test("permission-sensitive reads retain no-store when retried", async () => {
  const { calls } = serve([busy(), Response.json({ ok: true })]);
  await request("/v1/chat/search/message", { cache: "no-store" });
  expect(calls.map((call) => call.cache)).toEqual(["no-store", "no-store"]);
});

test("a rate-limited request waits out Retry-After without counting as an outage", async () => {
  const { calls } = serve([
    Response.json(
      { error: "Too many" },
      { status: 429, headers: { "retry-after": "1" } }
    ),
    Response.json({ ok: true }),
  ]);
  const response = await request("/v1/chat/sidebar");
  expect(await response.json()).toEqual({ ok: true });
  expect(calls).toHaveLength(2);
  expect(connectivity.status()).toBe("online");
});

test("writes are retried with the same body", async () => {
  const { calls } = serve([busy(), Response.json({ ok: true })]);
  await request("/v1/chat/workspaces/chws_1/pages", {
    method: "POST",
    body: '{"ids":[]}',
  });
  expect(calls.map((call) => call.body)).toEqual(['{"ids":[]}', '{"ids":[]}']);
});

test("a write that gets a 503 without Retry-After fails at once", async () => {
  const { calls } = serve([busy({})]);
  await expect(request("/v1/chat/sidebar", WRITE)).rejects.toBeInstanceOf(
    ApiError
  );
  expect(calls).toHaveLength(1);
});

test("gives up after two retries", async () => {
  const { calls } = serve([]);
  const error = await request("/v1/chat/search", WRITE).catch((cause) => cause);
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).status).toBe(503);
  expect(calls).toHaveLength(3);
});

test("a read that drops once waits for the health probe, then succeeds", async () => {
  const { calls, probes } = serve(
    [new TypeError("Failed to fetch"), Response.json({ ok: true })],
    [new Response(null, { status: 200 })]
  );
  const response = await request("/v1/chat/sidebar");
  expect(await response.json()).toEqual({ ok: true });
  expect(calls).toHaveLength(2);
  expect(probes).toHaveLength(1);
  expect(connectivity.status()).toBe("online");
});

test("reads during a 503 burst queue behind one probe instead of retrying", async () => {
  const { calls, probes } = serve(
    [
      busy({}),
      busy({}),
      busy({}),
      Response.json(1),
      Response.json(2),
      Response.json(3),
    ],
    [busy({}), new Response(null, { status: 200 })]
  );
  const reads = await Promise.all(
    ["a", "b", "c"].map((path) =>
      request(`/v1/${path}`).then((response) => response.json())
    )
  );
  expect(reads.sort()).toEqual([1, 2, 3]);
  expect(calls).toHaveLength(6);
  expect(probes).toHaveLength(2);
});

test("a cancelled read never counts as Avazal being unreachable", async () => {
  const navigation = new AbortController();
  navigation.abort();
  serve([new DOMException("aborted", "AbortError")]);
  await request("/v1/chat/sidebar", { signal: navigation.signal }).catch(
    () => undefined
  );
  expect(connectivity.status()).toBe("online");
});
