import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeMediaCache } from "./media-cache";

const dirs: string[] = [];

const cacheAt = (now: { value: number }, maxBytes = 1024) => {
  const dir = mkdtempSync(join(tmpdir(), "media-cache-"));
  dirs.push(dir);
  return {
    dir,
    cache: makeMediaCache({
      dir,
      maxBytes,
      maxFileBytes: 64,
      now: () => now.value,
    }),
  };
};

const file = (body: string, headers: Record<string, string> = {}) =>
  new Response(body, {
    headers: {
      "cache-control": "private, max-age=60, immutable",
      "content-length": String(body.length),
      "content-type": "image/jpeg",
      ...headers,
    },
  });

const settle = () => new Promise((done) => setTimeout(done, 200));

const storedAt = async (
  cache: ReturnType<typeof makeMediaCache>,
  key: string
) => {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const hit = await cache.read(key);
    if (hit !== null) {
      return hit;
    }
    await new Promise((done) => setTimeout(done, 20));
  }
  return null;
};

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("desktop media cache", () => {
  test("serves a kept file body from disk until its max-age runs out", async () => {
    const now = { value: 1000 };
    const { cache } = cacheAt(now);
    const key = cache.keyOf(
      "/v1/chat/workspaces/w/files/F1?variant=thumb",
      "s"
    );
    expect(await cache.keep(key, file("thumb")).text()).toBe("thumb");
    const hit = await storedAt(cache, key);
    expect([
      hit?.status,
      hit?.headers.get("content-type"),
      await hit?.text(),
    ]).toEqual([200, "image/jpeg", "thumb"]);
    now.value += 61_000;
    expect(await cache.read(key)).toBeNull();
  });

  test("keys are per session, so another account never reads them", async () => {
    const { cache } = cacheAt({ value: 0 });
    const url = "/v1/chat/workspaces/w/files/F1?variant=thumb";
    await cache.keep(cache.keyOf(url, "alice"), file("thumb")).text();
    expect(await storedAt(cache, cache.keyOf(url, "alice"))).not.toBeNull();
    expect(await cache.read(cache.keyOf(url, "bob"))).toBeNull();
  });

  test("keeps bodies that arrive without a length", async () => {
    const { cache } = cacheAt({ value: 0 });
    const key = cache.keyOf(
      "/v1/chat/workspaces/w/files/F2?variant=thumb",
      "s"
    );
    const chunked = new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("thumb"));
          controller.close();
        },
      }),
      { headers: { "cache-control": "private, max-age=60" } }
    );
    await cache.keep(key, chunked).text();
    expect(await (await storedAt(cache, key))?.text()).toBe("thumb");
  });

  test("skips failures, no-store and oversized bodies", async () => {
    const { cache, dir } = cacheAt({ value: 0 });
    const kept = [
      new Response("busy", {
        status: 503,
        headers: { "cache-control": "no-store" },
      }),
      file("thumb", { "cache-control": "no-store" }),
      file("x".repeat(100)),
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(100));
            controller.close();
          },
        }),
        { headers: { "cache-control": "private, max-age=60" } }
      ),
    ];
    for (const [index, response] of kept.entries()) {
      await cache.keep(cache.keyOf(String(index), "s"), response).text();
    }
    await settle();
    expect(readdirSync(dir)).toEqual([]);
  });
});
