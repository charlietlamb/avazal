import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { makeMemoryGate } from "../../src/http/memory-gate";

const MB = 1024 * 1024;

const gate = (readings: number[]) =>
  Effect.runSync(
    Effect.gen(function* () {
      let collections = 0;
      let rss = 0;
      const { guard, sample, drainShed } = yield* makeMemoryGate({
        shedBytes: 850 * MB,
        retryAfterSeconds: 5,
        rssBytes: () => rss,
        collect: () => {
          collections += 1;
          rss = readings.shift() ?? rss;
        },
      });
      const fetch = guard(() => Promise.resolve(new Response("ok")));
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
