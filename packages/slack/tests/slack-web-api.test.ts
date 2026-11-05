import { afterAll, describe, expect, test } from "bun:test";
import { slackWebApi } from "../scripts/slack-web-api";

interface Seen {
  readonly body: string;
  readonly contentType: string | null;
  readonly method: string;
}

const seen: Seen[] = [];
let limitedOnce = false;

const server = Bun.serve({
  port: 0,
  fetch: async (request) => {
    const method = new URL(request.url).pathname.split("/").at(-1) ?? "";
    seen.push({
      method,
      contentType: request.headers.get("content-type"),
      body: await request.text(),
    });
    if (method === "limited.once" && !limitedOnce) {
      limitedOnce = true;
      return new Response("", { status: 429, headers: { "retry-after": "0" } });
    }
    return Response.json(
      method === "fails" ? { ok: false, error: "nope" } : { ok: true, method }
    );
  },
});

afterAll(() => server.stop(true));

const api = slackWebApi({
  token: "xoxb-test",
  apiUrl: `http://127.0.0.1:${server.port}/api`,
});

describe("slackWebApi", () => {
  test("posts JSON by default and form fields as strings or JSON", async () => {
    await api.call("json.method", { channel: "C1", limit: 5 });
    await api.call(
      "form.method",
      { channel: "C1", limit: 5, inclusive: true, blocks: [{ a: 1 }] },
      true
    );

    expect(seen.at(-2)).toEqual({
      method: "json.method",
      contentType: "application/json; charset=utf-8",
      body: JSON.stringify({ channel: "C1", limit: 5 }),
    });
    expect(seen.at(-1)?.contentType).toBe("application/x-www-form-urlencoded");
    expect(Object.fromEntries(new URLSearchParams(seen.at(-1)?.body))).toEqual({
      channel: "C1",
      limit: "5",
      inclusive: "true",
      blocks: '[{"a":1}]',
    });
  });

  test("waits out a 429 and sends again", async () => {
    const body = await api.call<{ ok: boolean; method: string }>(
      "limited.once",
      {}
    );

    expect(body.method).toBe("limited.once");
    expect(seen.filter(({ method }) => method === "limited.once")).toHaveLength(
      2
    );
  });

  test("call throws on ok:false while send hands the body back", async () => {
    await expect(api.call("fails", {})).rejects.toThrow("fails failed: nope");
    expect(await api.send<{ ok: boolean; error: string }>("fails", {})).toEqual(
      { ok: false, error: "nope" }
    );
  });
});
