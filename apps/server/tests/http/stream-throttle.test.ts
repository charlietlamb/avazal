import { describe, expect, test } from "bun:test";
import { HttpApp, HttpServerResponse } from "@effect/platform";
import { Effect } from "effect";
import { makeStreamThrottle } from "../../src/http/stream-throttle";

const NOTICES = "http://localhost/v1/notices/events";

const throttled = Effect.runSync(
  Effect.map(
    makeStreamThrottle({ opens: 2, window: "1 minute", retryAfterSeconds: 10 }),
    (throttle) => HttpApp.toWebHandler(throttle(HttpServerResponse.text("ok")))
  )
);

const open = (url: string, cookie: string) =>
  throttled(
    new Request(url, { headers: { accept: "text/event-stream", cookie } })
  );

describe("stream throttle", () => {
  test("refuses a caller reopening one stream too fast, with Retry-After", async () => {
    expect((await open(NOTICES, "session=a")).status).toBe(200);
    expect((await open(`${NOTICES}?x=1`, "session=a")).status).toBe(200);
    const refused = await open(NOTICES, "session=a");
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBe("10");
  });

  test("counts each caller and each stream separately", async () => {
    expect((await open(NOTICES, "session=b")).status).toBe(200);
    expect(
      (await open("http://localhost/v1/chat/events", "session=a")).status
    ).toBe(200);
  });

  test("leaves ordinary requests alone", async () => {
    for (const _ of [1, 2, 3, 4]) {
      expect(
        (
          await throttled(
            new Request(NOTICES, { headers: { cookie: "session=a" } })
          )
        ).status
      ).toBe(200);
    }
  });
});
