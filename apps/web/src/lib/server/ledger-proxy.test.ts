import { afterEach, describe, expect, spyOn, test } from "bun:test";
import {
  ledgerApiProxyHandlers,
  ledgerProxyHandlers,
  proxyToLedger,
  proxyToLedgerApi,
} from "./ledger-proxy";

const LEDGER = "http://127.0.0.1:3200";
const SITE = "https://www.avazal.com";
const SESSION = "avazal.session_token=s";
const previous = process.env.LEDGER_API_ORIGIN;

type Proxy = typeof proxyToLedger;

afterEach(() => {
  if (previous === undefined) {
    delete process.env.LEDGER_API_ORIGIN;
  } else {
    process.env.LEDGER_API_ORIGIN = previous;
  }
});

const withCookies = (init: ResponseInit) => {
  const upstream = new Response("{}", init);
  upstream.headers.append("set-cookie", "avazal.session_token=x; Path=/");
  upstream.headers.append("set-cookie", "avazal.session_data=y; Path=/");
  return upstream;
};

const proxied = async (proxy: Proxy, request: Request, upstream: Response) => {
  process.env.LEDGER_API_ORIGIN = LEDGER;
  const fetchSpy = spyOn(globalThis, "fetch").mockResolvedValue(upstream);
  try {
    const response = await proxy({ request });
    return { response, call: fetchSpy.mock.calls[0] };
  } finally {
    fetchSpy.mockRestore();
  }
};

describe("ledgerProxyHandlers", () => {
  test("serves only the methods the ledger issuer uses", () => {
    expect(Object.keys(ledgerProxyHandlers).sort()).toEqual(["GET", "POST"]);
  });

  test("forwards to the ledger API with the session cookie and strips every Set-Cookie", async () => {
    const { response, call } = await proxied(
      proxyToLedger,
      new Request(`${SITE}/api/ledger/auth/oauth2/authorize?client_id=c`, {
        headers: { cookie: SESSION },
      }),
      withCookies({ status: 302, headers: { location: "/oauth/ledger?sig=1" } })
    );
    expect(String(call?.[0])).toBe(
      `${LEDGER}/api/ledger/auth/oauth2/authorize?client_id=c`
    );
    expect(new Headers(call?.[1]?.headers).get("cookie")).toBe(SESSION);
    expect(call?.[1]?.mode).toBe("same-origin");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/oauth/ledger?sig=1");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  test("fails closed when the ledger API is not configured", async () => {
    delete process.env.LEDGER_API_ORIGIN;
    const response = await proxyToLedger({
      request: new Request(`${SITE}/api/ledger/auth/oauth2/token`, {
        method: "POST",
      }),
    });
    expect(response.status).toBe(500);
  });
});

describe("ledgerApiProxyHandlers", () => {
  const search = (init: RequestInit = {}) =>
    new Request(`${SITE}/api/ledger/v1/events.search?trace=1`, {
      method: "POST",
      body: JSON.stringify({ query: "deploy" }),
      ...init,
      headers: { "content-type": "application/json", cookie: SESSION },
    });

  test("answers 405 to every method but POST, the one ledger operations use", () => {
    const { POST, ...others } = ledgerApiProxyHandlers;
    expect(POST).toBe(proxyToLedgerApi);
    expect(Object.keys(others)).toEqual(["GET", "PUT", "PATCH", "DELETE"]);
    for (const refuse of Object.values(others)) {
      const response = refuse();
      expect(response.status).toBe(405);
      expect(response.headers.get("allow")).toBe("POST");
    }
  });

  const sent = async (headers: Record<string, string>) => {
    const request = search();
    for (const [name, value] of Object.entries(headers)) {
      request.headers.set(name, value);
    }
    const { response, call } = await proxied(
      proxyToLedgerApi,
      request,
      new Response("{}")
    );
    return { status: response.status, forwarded: call !== undefined };
  };

  test("forwards a same-origin write", async () => {
    expect(
      await sent({ origin: SITE, "sec-fetch-site": "same-origin" })
    ).toEqual({ status: 200, forwarded: true });
  });

  test("refuses a write from a foreign origin", async () => {
    expect(await sent({ origin: "https://evil.example" })).toEqual({
      status: 403,
      forwarded: false,
    });
    expect(await sent({ "sec-fetch-site": "cross-site" })).toEqual({
      status: 403,
      forwarded: false,
    });
    expect(await sent({ origin: "null" })).toEqual({
      status: 403,
      forwarded: false,
    });
  });

  test("refuses a write from a sibling subdomain", async () => {
    expect(
      await sent({
        origin: "https://docs.avazal.com",
        "sec-fetch-site": "same-site",
      })
    ).toEqual({ status: 403, forwarded: false });
    expect(await sent({ "sec-fetch-site": "same-site" })).toEqual({
      status: 403,
      forwarded: false,
    });
  });

  test("forwards a client that sends neither Origin nor Sec-Fetch-Site", async () => {
    expect(await sent({})).toEqual({ status: 200, forwarded: true });
  });

  test("forwards a bearer-authenticated call whatever its origin", async () => {
    expect(
      await sent({ origin: "https://evil.example", authorization: "Bearer t" })
    ).toEqual({ status: 200, forwarded: true });
  });

  test("refuses a body over the size cap before reaching the ledger API", async () => {
    const { response, call } = await proxied(
      proxyToLedgerApi,
      search({ body: "x".repeat(1_048_577) }),
      new Response("{}")
    );
    expect(response.status).toBe(413);
    expect(call).toBeUndefined();
  });

  test("forwards an operation to /v1 on the ledger API with the session cookie and its body", async () => {
    const { response, call } = await proxied(
      proxyToLedgerApi,
      search(),
      withCookies({ status: 200 })
    );
    expect(String(call?.[0])).toBe(`${LEDGER}/v1/events.search?trace=1`);
    expect(call?.[1]?.method).toBe("POST");
    expect(new Headers(call?.[1]?.headers).get("cookie")).toBe(SESSION);
    expect(new TextDecoder().decode(call?.[1]?.body as ArrayBuffer)).toBe(
      '{"query":"deploy"}'
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({});
  });

  test("strips Set-Cookie from every response, whatever its status", async () => {
    for (const status of [200, 401, 500]) {
      const { response } = await proxied(
        proxyToLedgerApi,
        search(),
        withCookies({ status })
      );
      expect(response.status).toBe(status);
      expect(response.headers.getSetCookie()).toEqual([]);
    }
  });

  test("answers 502 without a cookie when the ledger API is unreachable", async () => {
    process.env.LEDGER_API_ORIGIN = LEDGER;
    const fetchSpy = spyOn(globalThis, "fetch").mockRejectedValue(
      new TypeError("fetch failed")
    );
    try {
      const response = await proxyToLedgerApi({ request: search() });
      expect(response.status).toBe(502);
      expect(response.headers.getSetCookie()).toEqual([]);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  test("fails closed when the ledger API is not configured", async () => {
    delete process.env.LEDGER_API_ORIGIN;
    const response = await proxyToLedgerApi({ request: search() });
    expect(response.status).toBe(500);
  });
});
