import { describe, expect, test } from "bun:test";
import { revalidate } from "../../src/http/etag";

const WEAK_ETAG = /^W\/"[0-9a-z]+-[0-9a-z]+"$/;
const SIDEBAR = "http://localhost/v1/chat/sidebar?workspaceId=chws_1";

const sidebar = (text = '{"rows":[1,2,3]}') =>
  new Response(text, { headers: { "content-type": "application/json" } });

const get = (url: string, ifNoneMatch?: string) =>
  new Request(url, {
    headers: ifNoneMatch === undefined ? {} : { "if-none-match": ifNoneMatch },
  });

const etagOf = async (text?: string) =>
  (await revalidate(get(SIDEBAR), sidebar(text))).headers.get("etag") ?? "";

describe("revalidate", () => {
  test("tags revalidated reads with a weak etag the browser must revalidate", async () => {
    const response = await revalidate(get(SIDEBAR), sidebar());
    expect(response.headers.get("etag")).toMatch(WEAK_ETAG);
    expect(response.headers.get("cache-control")).toBe("private, no-cache");
    expect(await response.text()).toBe('{"rows":[1,2,3]}');
  });

  test("the same body keeps its etag and a different body changes it", async () => {
    expect(await etagOf()).toBe(await etagOf());
    expect(await etagOf()).not.toBe(await etagOf('{"rows":[1,2]}'));
  });

  test("a matching If-None-Match gets an empty 304", async () => {
    const etag = await etagOf();
    for (const header of [etag, etag.slice(2), `W/"other", ${etag}`, "*"]) {
      const response = await revalidate(get(SIDEBAR, header), sidebar());
      expect(response.status).toBe(304);
      expect(response.headers.get("etag")).toBe(etag);
      expect(response.headers.has("content-type")).toBe(false);
      expect(await response.text()).toBe("");
    }
  });

  test("a stale If-None-Match gets the full body", async () => {
    const response = await revalidate(get(SIDEBAR, 'W/"stale"'), sidebar());
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('{"rows":[1,2,3]}');
  });

  test("covers threads, activity and messages but not other reads, writes or errors", async () => {
    for (const path of [
      "/v1/chat/threads",
      "/v1/chat/activity?tab=all",
      "/v1/chat/conversations/chcv_1/messages",
    ]) {
      const response = await revalidate(
        get(`http://localhost${path}`),
        sidebar()
      );
      expect(response.headers.has("etag")).toBe(true);
    }
    const untouched = [
      [get("http://localhost/v1/chat/workspaces"), sidebar()],
      [new Request(SIDEBAR, { method: "POST" }), sidebar()],
      [get(SIDEBAR), new Response("{}", { status: 500 })],
    ] as const;
    for (const [request, response] of untouched) {
      expect(await revalidate(request, response)).toBe(response);
    }
  });
});
