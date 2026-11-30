import { describe, expect, spyOn, test } from "bun:test";
import { apiProxyHandlers, proxyToServer } from "./proxy";

const SERVER = "http://127.0.0.1:3003";

const restoreServerUrl = (previous: string | undefined) => {
  if (previous === undefined) {
    delete process.env.AUTH_SERVER_URL;
    return;
  }
  process.env.AUTH_SERVER_URL = previous;
};

const forwardedHeaders = async (request: Request): Promise<Headers> => {
  const previous = process.env.AUTH_SERVER_URL;
  process.env.AUTH_SERVER_URL = SERVER;
  const fetchSpy = spyOn(globalThis, "fetch").mockResolvedValue(
    new Response("ok")
  );
  try {
    await proxyToServer({ request });
    const init = fetchSpy.mock.calls[0]?.[1];
    return new Headers(init?.headers);
  } finally {
    fetchSpy.mockRestore();
    restoreServerUrl(previous);
  }
};

describe("apiProxyHandlers", () => {
  test("forwards every method the API uses, including PATCH", () => {
    expect(Object.keys(apiProxyHandlers).sort()).toEqual([
      "DELETE",
      "GET",
      "PATCH",
      "POST",
      "PUT",
    ]);
  });

  test("forwards the original Host so the server can see tunnelled requests", async () => {
    const headers = await forwardedHeaders(
      new Request("http://localhost:3005/api/dev/sign-in", {
        method: "POST",
        headers: {
          host: "abc.trycloudflare.com",
          "x-forwarded-host": "localhost:3005",
        },
      })
    );
    expect(headers.get("x-forwarded-host")).toBe("abc.trycloudflare.com");
    expect(headers.get("host")).toBeNull();
  });

  test("a GET that arrived with a body is forwarded without its framing headers", async () => {
    const headers = await forwardedHeaders(
      new Request("http://localhost:3005/v1/triggers", {
        headers: { "content-length": "14", "transfer-encoding": "chunked" },
      })
    );
    expect(headers.get("content-length")).toBeNull();
    expect(headers.get("transfer-encoding")).toBeNull();
  });

  test("cancels the upstream request when the browser goes away", async () => {
    const previous = process.env.AUTH_SERVER_URL;
    process.env.AUTH_SERVER_URL = SERVER;
    const fetchSpy = spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("ok")
    );
    const browser = new AbortController();
    try {
      await proxyToServer({
        request: new Request("http://localhost:3005/v1/chat/events", {
          signal: browser.signal,
        }),
      });
      const upstream = fetchSpy.mock.calls[0]?.[1]?.signal;
      browser.abort();
      expect(upstream?.aborted).toBe(true);
    } finally {
      fetchSpy.mockRestore();
      restoreServerUrl(previous);
    }
  });
});
