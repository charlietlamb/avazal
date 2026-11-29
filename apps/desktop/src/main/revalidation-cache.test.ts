import { expect, test } from "bun:test";
import { makeRevalidationCache } from "./revalidation-cache";

const ETAG = 'W/"9-abc"';

const fresh = (body: string, etag: string | null = ETAG) =>
  new Response(body, {
    headers: {
      "content-type": "application/json",
      ...(etag === null ? {} : { etag }),
    },
  });

const notModified = () =>
  new Response(null, { status: 304, headers: { etag: ETAG } });

const conditionalFor = (
  cache: ReturnType<typeof makeRevalidationCache>,
  key: string
) => {
  const headers = new Headers();
  cache.conditional(key, headers);
  return headers.get("if-none-match");
};

test("a 304 replays the cached body as a 200", async () => {
  const cache = makeRevalidationCache();
  expect(conditionalFor(cache, "a")).toBeNull();
  expect(await (await cache.settle("a", fresh('{"n":1}'))).text()).toBe(
    '{"n":1}'
  );
  expect(conditionalFor(cache, "a")).toBe(ETAG);
  const replayed = await cache.settle("a", notModified());
  expect(replayed.status).toBe(200);
  expect(replayed.headers.get("content-type")).toBe("application/json");
  expect(await replayed.text()).toBe('{"n":1}');
});

test("responses without an etag or with errors are not kept", async () => {
  const cache = makeRevalidationCache();
  await cache.settle("a", fresh("{}"));
  await cache.settle("a", new Response("nope", { status: 500 }));
  expect(conditionalFor(cache, "a")).toBeNull();
  await cache.settle("b", fresh("{}", null));
  expect(conditionalFor(cache, "b")).toBeNull();
});

test("an existing If-None-Match is left alone", async () => {
  const cache = makeRevalidationCache();
  await cache.settle("a", fresh("{}"));
  const headers = new Headers({ "if-none-match": 'W/"other"' });
  cache.conditional("a", headers);
  expect(headers.get("if-none-match")).toBe('W/"other"');
});

test("the least recently used entry is evicted past the limit", async () => {
  const cache = makeRevalidationCache(2);
  await cache.settle("a", fresh("{}"));
  await cache.settle("b", fresh("{}"));
  await cache.settle("a", notModified());
  await cache.settle("c", fresh("{}"));
  expect(conditionalFor(cache, "a")).toBe(ETAG);
  expect(conditionalFor(cache, "b")).toBeNull();
  expect(conditionalFor(cache, "c")).toBe(ETAG);
});
