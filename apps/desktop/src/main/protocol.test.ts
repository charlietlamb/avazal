import { describe, expect, test } from "bun:test";
import { FastCheck } from "effect";
import {
  apiCacheControl,
  apiResponseHeaders,
  contentSecurityPolicy,
  devTarget,
  isApiPath,
  isBundleAsset,
  resolveAsset,
} from "./protocol";

const ROOT = "/app/renderer";

describe("app protocol", () => {
  test("routes the API and auth through the proxy", () => {
    expect(isApiPath("/v1/mail/events")).toBe(true);
    expect(isApiPath("/api/auth/get-session")).toBe(true);
    expect(isApiPath("/inbox")).toBe(false);
    expect(isApiPath("/v1mail")).toBe(false);
  });

  test("only chat file bodies keep the API's cache policy", () => {
    const immutable = "private, max-age=604800, immutable";
    expect(
      apiCacheControl("/v1/chat/workspaces/chws_1/files/F1", immutable)
    ).toBe(immutable);
    expect(apiCacheControl("/v1/chat/workspaces/chws_1/files/F1", null)).toBe(
      "no-store"
    );
    expect(apiCacheControl("/v1/chat/workspaces/chws_1/files", immutable)).toBe(
      "no-store"
    );
    expect(apiCacheControl("/v1/chat/sidebar", immutable)).toBe("no-store");
  });

  test("sets the length of an unencoded chat file range from its byte offsets", () => {
    const path = "/v1/chat/workspaces/chws_1/files/F1";
    const headers = {
      "content-range": "bytes 360448-373396/373397",
      "transfer-encoding": "chunked",
    };
    const response = new Response(null, { status: 206, headers });
    const forwarded = apiResponseHeaders(path, response);
    expect(forwarded.get("content-length")).toBe("12949");
    expect(forwarded.get("content-range")).toBe(headers["content-range"]);
    expect(forwarded.has("transfer-encoding")).toBe(false);
    expect(
      apiResponseHeaders("/v1/other", response).has("content-length")
    ).toBe(false);
  });

  test("does not infer lengths for encoded, malformed, or non-partial responses", () => {
    const path = "/v1/chat/workspaces/chws_1/files/F1";
    const headers = { "content-range": "bytes 2-4/10" };
    const length = (status: number, values: Record<string, string>) =>
      apiResponseHeaders(
        path,
        new Response(null, { status, headers: values })
      ).get("content-length");
    expect(length(206, { ...headers, "content-length": "7" })).toBe("7");
    expect(length(206, { "content-range": "bytes 0-9/10" })).toBe("10");
    expect(length(206, { "content-range": "bytes 9-9/10" })).toBe("1");
    expect(length(206, { ...headers, "content-encoding": "gzip" })).toBeNull();
    expect(
      length(206, {
        ...headers,
        "content-encoding": "gzip",
        "content-length": "7",
      })
    ).toBeNull();
    expect(
      length(206, {
        ...headers,
        "content-type": "multipart/byteranges; boundary=a",
      })
    ).toBeNull();
    expect(
      length(206, { ...headers, "transfer-encoding": "gzip, chunked" })
    ).toBeNull();
    for (const range of [
      "bytes 4-2/10",
      "bytes 2-4/4",
      "bytes 2-4/*",
      "bytes 2-4/9007199254740992",
      "bytes 2-4/10, bytes 6-8/10",
    ]) {
      expect(length(206, { "content-range": range })).toBeNull();
    }
    expect(length(206, {})).toBeNull();
    expect(length(200, headers)).toBeNull();
  });

  test("only hashed bundle files 404 when missing", () => {
    expect(isBundleAsset("/assets/emoji-picker-panel-abc.js")).toBe(true);
    expect(isBundleAsset("/chat/team")).toBe(false);
  });

  test("serves files inside the bundle only", () => {
    expect(resolveAsset(ROOT, "/assets/index.js")).toBe(
      "/app/renderer/assets/index.js"
    );
    expect(resolveAsset(ROOT, "/../secrets")).toBeNull();
    expect(resolveAsset(ROOT, "/%2e%2e/secrets")).toBeNull();
    expect(resolveAsset(ROOT, "/a%00b")).toBeNull();
    expect(resolveAsset(ROOT, "/")).toBeNull();
    expect(resolveAsset(ROOT, "/chat/%E0%A4%A")).toBeNull();
  });

  test("never resolves a request path outside the bundle", () => {
    const segment = FastCheck.oneof(
      FastCheck.constantFrom(
        "..",
        ".",
        "%2e%2e",
        "%2E.",
        "%00",
        "%",
        "%E0%A4%A"
      ),
      FastCheck.string(),
      FastCheck.webSegment()
    );
    FastCheck.assert(
      FastCheck.property(FastCheck.array(segment), (segments) => {
        const file = resolveAsset(ROOT, `/${segments.join("/")}`);
        expect(file === null || file.startsWith(`${ROOT}/`)).toBe(true);
      }),
      { numRuns: 2000, seed: 42 }
    );
  });

  test("production CSP allows only the app itself", () => {
    const csp = contentSecurityPolicy(undefined);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("connect-src 'self';");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("media-src 'self' blob:");
    expect(csp).toContain("'wasm-unsafe-eval'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toContain("localhost");
  });

  test("the dev proxy never leaves the dev server's origin", () => {
    const dev = "http://localhost:3007";
    for (const path of [
      "//evil.example",
      "/\\evil.example",
      "/x/..//evil.example",
      "/x/../\\evil.example",
      "/%2F%2Fevil.example",
      "/%5Cevil.example",
    ]) {
      expect(new URL(devTarget(dev, `app://avazal${path}`)).origin).toBe(dev);
    }
    expect(devTarget(dev, "app://avazal/oauth/ledger?a=1")).toBe(
      `${dev}/oauth/ledger?a=1`
    );
  });

  test("dev CSP adds the Vite origin and its websocket", () => {
    const csp = contentSecurityPolicy("http://localhost:3007");
    expect(csp).toContain(
      "connect-src 'self' http://localhost:3007 ws://localhost:3007"
    );
  });
});
