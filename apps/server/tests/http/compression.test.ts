import { describe, expect, test } from "bun:test";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { compress, negotiate } from "../../src/http/compression";

const body = JSON.stringify({
  rows: Array.from({ length: 200 }, (_, index) => ({ index, name: "row" })),
});

const jsonResponse = (text = body, headers: Record<string, string> = {}) =>
  new Response(text, {
    headers: {
      "content-type": "application/json",
      "content-length": String(Buffer.byteLength(text)),
      ...headers,
    },
  });

const accepting = (encoding?: string) =>
  new Request(
    "http://localhost/v1/chat/sidebar",
    encoding === undefined ? {} : { headers: { "accept-encoding": encoding } }
  );

describe("negotiate", () => {
  test("prefers brotli, falls back to gzip and honours q=0", () => {
    expect(negotiate("gzip, deflate, br, zstd")).toBe("br");
    expect(negotiate("gzip, deflate")).toBe("gzip");
    expect(negotiate("br;q=0, gzip;q=0.5")).toBe("gzip");
    expect(negotiate("*")).toBe("br");
    expect(negotiate("br;q=0, *;q=0")).toBeUndefined();
    expect(negotiate("identity")).toBeUndefined();
    expect(negotiate(null)).toBeUndefined();
  });
});

describe("compress", () => {
  test("brotli-encodes JSON past the threshold and varies on accept-encoding", async () => {
    const response = await compress(accepting("gzip, br"), jsonResponse());
    expect(response.headers.get("content-encoding")).toBe("br");
    expect(response.headers.get("vary")).toBe("accept-encoding");
    expect(response.headers.has("content-length")).toBe(false);
    const decoded = brotliDecompressSync(await response.bytes()).toString();
    expect(decoded).toBe(body);
  });

  test("gzip-encodes for clients without brotli", async () => {
    const response = await compress(accepting("gzip"), jsonResponse());
    expect(response.headers.get("content-encoding")).toBe("gzip");
    expect(gunzipSync(await response.bytes()).toString()).toBe(body);
  });

  test("sends identity with vary to clients that accept nothing", async () => {
    const response = await compress(accepting(), jsonResponse());
    expect(response.headers.has("content-encoding")).toBe(false);
    expect(response.headers.get("vary")).toBe("accept-encoding");
    expect(await response.text()).toBe(body);
  });

  test("leaves event streams, small bodies, other types and encoded bodies alone", async () => {
    const stream = new Response(new ReadableStream(), {
      headers: { "content-type": "text/event-stream" },
    });
    const passed = [
      stream,
      jsonResponse('{"ok":true}'),
      jsonResponse(body, { "content-type": "image/png" }),
      jsonResponse(body, { "content-encoding": "gzip" }),
      new Response(body, { headers: { "content-type": "application/json" } }),
    ];
    for (const response of passed) {
      expect(await compress(accepting("br, gzip"), response)).toBe(response);
    }
    expect(stream.bodyUsed).toBe(false);
  });
});
