import { describe, expect, test } from "bun:test";
import { withRetryAfter } from "../../src/http/retry-after";

const serve = (response: Response) =>
  withRetryAfter(() => Promise.resolve(response))(
    new Request("http://localhost/v1/chat/sidebar")
  );

describe("withRetryAfter", () => {
  test("adds the default Retry-After to a 503 that has none", async () => {
    const response = await serve(
      Response.json({ error: "Server busy" }, { status: 503 })
    );
    expect(response.headers.get("retry-after")).toBe("5");
    expect(await response.json()).toEqual({ error: "Server busy" });
  });

  test("uses the body's retryAfterSeconds for a rate-limited 429", async () => {
    const response = await serve(
      Response.json(
        { _tag: "RateLimited", retryAfterSeconds: 12.2 },
        { status: 429 }
      )
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("13");
  });

  test("keeps a route's own Retry-After", async () => {
    const response = await serve(
      new Response(null, { status: 429, headers: { "retry-after": "10" } })
    );
    expect(response.headers.get("retry-after")).toBe("10");
  });

  test("falls back to the default for a non-JSON 503", async () => {
    const response = await serve(new Response("down", { status: 503 }));
    expect(response.headers.get("retry-after")).toBe("5");
    expect(await response.text()).toBe("down");
  });

  test("answers a busy Slack budget with 429 and its Retry-After", async () => {
    const body = {
      _tag: "ChatRejected",
      reason: "Slack is busy. Try again in 42s",
      retryAfterSeconds: 41.3,
    };
    const response = await serve(Response.json(body, { status: 422 }));
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("42");
    expect(await response.json()).toEqual(body);
  });

  test("keeps real rejections as 422 without Retry-After", async () => {
    for (const body of [
      { _tag: "ChatRejected", reason: "Slack can no longer see this" },
      { _tag: "ChatRejected", reason: "Reconnect Slack", reconnect: true },
      { _tag: "DocumentRejected", retryAfterSeconds: 10 },
    ]) {
      const response = await serve(Response.json(body, { status: 422 }));
      expect(response.status).toBe(422);
      expect(response.headers.get("retry-after")).toBeNull();
      expect(await response.json()).toEqual(body);
    }
  });

  test("leaves other statuses alone", async () => {
    for (const status of [200, 401, 403, 404, 500]) {
      const response = await serve(new Response(null, { status }));
      expect(response.headers.get("retry-after")).toBeNull();
    }
  });
});
