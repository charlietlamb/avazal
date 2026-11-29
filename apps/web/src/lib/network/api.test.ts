import { afterEach, expect, test } from "bun:test";
import { ApiError, request } from "@/lib/network/api";

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

const busy = (headers: HeadersInit = { "retry-after": "1" }) =>
  Response.json({ error: "Server busy" }, { status: 503, headers });

const serve = (responses: Response[]) => {
  const calls: RequestInit[] = [];
  globalThis.fetch = ((_path: string, init: RequestInit) => {
    calls.push(init);
    return Promise.resolve(responses[calls.length - 1] ?? busy());
  }) as typeof fetch;
  return calls;
};

test("a shed request waits for Retry-After and tries again", async () => {
  const calls = serve([busy(), Response.json({ ok: true })]);
  const started = performance.now();
  const response = await request("/v1/chat/sidebar");
  expect(await response.json()).toEqual({ ok: true });
  expect(calls).toHaveLength(2);
  expect(performance.now() - started).toBeGreaterThanOrEqual(990);
  expect(calls[0]?.cache).toBe("no-cache");
});

test("permission-sensitive reads retain no-store when retried", async () => {
  const calls = serve([busy(), Response.json({ ok: true })]);
  await request("/v1/chat/search/message", { cache: "no-store" });
  expect(calls.map((call) => call.cache)).toEqual(["no-store", "no-store"]);
});

test("writes are retried with the same body", async () => {
  const calls = serve([busy(), Response.json({ ok: true })]);
  await request("/v1/chat/workspaces/chws_1/pages", {
    method: "POST",
    body: '{"ids":[]}',
  });
  expect(calls.map((call) => call.body)).toEqual(['{"ids":[]}', '{"ids":[]}']);
});

test("a 503 without Retry-After fails at once", async () => {
  const calls = serve([busy({})]);
  await expect(request("/v1/chat/sidebar")).rejects.toBeInstanceOf(ApiError);
  expect(calls).toHaveLength(1);
});

test("gives up after two retries", async () => {
  const calls = serve([]);
  const error = await request("/v1/chat/search").catch((cause) => cause);
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).status).toBe(503);
  expect(calls).toHaveLength(3);
});
