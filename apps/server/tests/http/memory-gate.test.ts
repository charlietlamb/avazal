import { describe, expect, test } from "bun:test";
import type { AuthInstance } from "@avazal/auth";
import { Effect, TestClock, TestContext } from "effect";
import { makeMemoryGate } from "../../src/http/memory-gate";
import { withRetryAfter } from "../../src/http/retry-after";
import { route } from "../../src/routes";

const MB = 1024 * 1024;

const unreachable = () => {
  throw new Error("health must not reach auth, the API or deep checks");
};

const gate = (
  readings: number[],
  serve: (request: Request) => Promise<Response> = () =>
    Promise.resolve(new Response("ok"))
) =>
  Effect.runSync(
    Effect.gen(function* () {
      let collections = 0;
      let rss = 0;
      const { guard, sample, drainShed } = yield* makeMemoryGate({
        shedBytes: 850 * MB,
        rssBytes: () => rss,
        collect: () => {
          collections += 1;
          rss = readings.shift() ?? rss;
        },
      });
      const fetch = withRetryAfter(guard(serve));
      const at = (mb: number) => {
        rss = mb * MB;
        Effect.runSync(sample);
      };
      return {
        fetch,
        at,
        collections: () => collections,
        shed: () => Effect.runSync(drainShed),
      };
    })
  );

describe("memory gate", () => {
  test("serves while memory is under the limit", async () => {
    const { fetch, at, collections } = gate([]);
    at(700);
    expect(
      (await fetch(new Request("http://localhost/v1/chat/sidebar"))).status
    ).toBe(200);
    expect(collections()).toBe(0);
  });

  test("collects first and keeps serving when that frees enough", async () => {
    const { fetch, at, collections } = gate([600 * MB]);
    at(900);
    expect(collections()).toBe(1);
    expect(
      (await fetch(new Request("http://localhost/v1/chat/sidebar"))).status
    ).toBe(200);
  });

  test("sheds with Retry-After but keeps health checks up, then recovers", async () => {
    const { fetch, at } = gate([900 * MB]);
    at(900);
    const shed = await fetch(new Request("http://localhost/v1/chat/sidebar"));
    expect(shed.status).toBe(503);
    expect(shed.headers.get("retry-after")).toBe("5");
    expect(await shed.json()).toEqual({ error: "Server busy" });
    expect((await fetch(new Request("http://localhost/healthz"))).status).toBe(
      200
    );
    at(700);
    expect(
      (await fetch(new Request("http://localhost/v1/chat/sidebar"))).status
    ).toBe(200);
  });

  test("/v1/health answers 200 from the router without auth while other requests shed", async () => {
    const { fetch, at } = gate([900 * MB], async (request) =>
      route(
        request,
        new Proxy({} as AuthInstance, { get: unreachable }),
        unreachable,
        {},
        unreachable,
        unreachable,
        {
          api: "http://localhost",
          site: "http://localhost",
          docs: "http://localhost",
          aliases: [],
          allowLegacyTokens: false,
        },
        unreachable
      )
    );
    at(900);
    const health = await fetch(new Request("http://localhost/v1/health"));
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true });
    const shed = await fetch(new Request("http://localhost/v1/work/items/1"));
    expect(shed.status).toBe(503);
    expect(shed.headers.get("retry-after")).toBe("5");
  });

  test("backs off forced collections that leave memory over the limit, and resets once under", async () => {
    let rss = 900 * MB;
    const collectedAt: number[] = [];
    await Effect.runPromise(
      Effect.gen(function* () {
        const { sample } = yield* makeMemoryGate({
          shedBytes: 850 * MB,
          rssBytes: () => rss,
          collect: () => {
            collectedAt.push(collectedAt.length);
          },
        });
        const seconds: number[] = [];
        for (let second = 0; second < 200; second += 1) {
          if (second === 150) {
            rss = 700 * MB;
          }
          if (second === 151) {
            rss = 900 * MB;
          }
          const before = collectedAt.length;
          yield* sample;
          if (collectedAt.length > before) {
            seconds.push(second);
          }
          yield* TestClock.adjust("1 second");
        }
        expect(seconds).toEqual([0, 20, 60, 140, 151, 171]);
      }).pipe(Effect.provide(TestContext.TestContext))
    );
  });

  test("counts shed requests, not health checks, and resets on drain", async () => {
    const { fetch, at, shed } = gate([900 * MB]);
    at(900);
    await fetch(new Request("http://localhost/v1/chat/sidebar"));
    await fetch(new Request("http://localhost/v1/notices/events"));
    await fetch(new Request("http://localhost/healthz"));
    expect(shed()).toBe(2);
    expect(shed()).toBe(0);
  });
});
