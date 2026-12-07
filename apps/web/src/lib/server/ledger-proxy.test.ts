import { afterEach, describe, expect, spyOn, test } from "bun:test";
import {
  ledgerApiProxyHandlers,
  ledgerProxyHandlers,
  proxyToLedger,
  proxyToLedgerApi,
  proxyToLedgerSetup,
} from "./ledger-proxy";

const LEDGER = "http://127.0.0.1:3200/ledger";
const SITE = "https://www.avazal.com";
const SESSION = "avazal.session_token=s";
const previous = process.env.LEDGER_API_URL;

type Proxy = typeof proxyToLedger;

afterEach(() => {
  if (previous === undefined) {
    delete process.env.LEDGER_API_URL;
  } else {
    process.env.LEDGER_API_URL = previous;
  }
});

const withCookies = (init: ResponseInit) => {
  const upstream = new Response("{}", init);
  upstream.headers.append("set-cookie", "avazal.session_token=x; Path=/");
  upstream.headers.append("set-cookie", "avazal.session_data=y; Path=/");
  return upstream;
};

const proxied = async (proxy: Proxy, request: Request, upstream: Response) => {
  process.env.LEDGER_API_URL = LEDGER;
  const fetchSpy = spyOn(globalThis, "fetch").mockResolvedValue(upstream);
  try {
    const response = await proxy({ request });
    return { response, call: fetchSpy.mock.calls[0] };
  } finally {
    fetchSpy.mockRestore();
  }
};

describe("ledgerProxyHandlers", () => {
  test("serves GET and POST and refuses preflights instead of rendering the app", () => {
    const { GET, POST, OPTIONS, ...rest } = ledgerProxyHandlers;
    expect([GET, POST]).toEqual([proxyToLedger, proxyToLedger]);
    expect(rest).toEqual({});
    const response = OPTIONS();
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("GET, POST");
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

  test("defaults the issuer upstream to the Ledger mounted on the API host", async () => {
    delete process.env.LEDGER_API_URL;
    const fetchSpy = spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("{}")
    );
    try {
      await proxyToLedger({
        request: new Request(`${SITE}/api/ledger/auth/oauth2/token`, {
          method: "POST",
        }),
      });
      expect(String(fetchSpy.mock.calls[0]?.[0])).toBe(
        "https://api.avazal.com/ledger/api/ledger/auth/oauth2/token"
      );
    } finally {
      fetchSpy.mockRestore();
    }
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
    expect(Object.keys(others)).toEqual([
      "GET",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ]);
    for (const refuse of Object.values(others)) {
      const response = refuse();
      expect(response.status).toBe(405);
      expect(response.headers.get("allow")).toBe("POST");
    }
  });

  const outcome = async (request: Request) => {
    const { response, call } = await proxied(
      proxyToLedgerApi,
      request,
      new Response("{}")
    );
    return { status: response.status, forwarded: call !== undefined };
  };

  const sent = (headers: Record<string, string>, request = search()) => {
    for (const [name, value] of Object.entries(headers)) {
      request.headers.set(name, value);
    }
    return outcome(request);
  };

  const streamed = (chunks: Iterable<Uint8Array>, declared?: number) => {
    const source = chunks[Symbol.iterator]();
    const body = new ReadableStream<Uint8Array>({
      pull: (controller) => {
        const next = source.next();
        if (next.done) {
          controller.close();
        } else {
          controller.enqueue(next.value);
        }
      },
    });
    return outcome(
      new Request(`${SITE}/api/ledger/v1/events.search`, {
        method: "POST",
        body,
        headers: {
          cookie: SESSION,
          ...(declared === undefined
            ? {}
            : { "content-length": String(declared) }),
        },
      })
    );
  };

  const REFUSED = { status: 403, forwarded: false };
  const TOO_LARGE = { status: 413, forwarded: false };
  const FOREIGN = "https://evil.example";

  test("forwards a same-origin write", async () => {
    expect(
      await sent({ origin: SITE, "sec-fetch-site": "same-origin" })
    ).toEqual({ status: 200, forwarded: true });
  });

  test("refuses the site's own host on another scheme or port", async () => {
    expect(await sent({ origin: "http://www.avazal.com" })).toEqual(REFUSED);
    expect(await sent({ origin: `${SITE}:8443` })).toEqual(REFUSED);
  });

  test("refuses a foreign origin that names itself as the Host", async () => {
    expect(await sent({ host: "evil.example", origin: FOREIGN })).toEqual(
      REFUSED
    );
  });

  test("trusts the origins the session's issuer trusts", async () => {
    const previousOrigins = process.env.AUTH_TRUSTED_ORIGINS;
    process.env.AUTH_TRUSTED_ORIGINS =
      "http://127.0.0.1:3005, http://localhost:3005";
    try {
      expect(await sent({ origin: "http://localhost:3005" })).toEqual({
        status: 200,
        forwarded: true,
      });
      expect(await sent({ origin: SITE })).toEqual(REFUSED);
      process.env.AUTH_TRUSTED_ORIGINS = "null, http://localhost:3005/";
      expect(await sent({ origin: "null" })).toEqual(REFUSED);
      expect(await sent({ origin: "http://localhost:3005" })).toEqual(REFUSED);
    } finally {
      if (previousOrigins === undefined) {
        delete process.env.AUTH_TRUSTED_ORIGINS;
      } else {
        process.env.AUTH_TRUSTED_ORIGINS = previousOrigins;
      }
    }
  });

  test("checks the origin of a cookie the ledger API would read as the session", async () => {
    for (const authorization of [
      "Basic eDp5",
      "Bearer",
      "Bearer a b",
      "Bearer\u00a0x",
      "Bearer té",
    ]) {
      expect(await sent({ origin: FOREIGN, authorization })).toEqual(REFUSED);
    }
  });

  test("forwards a bearer token without a cookie, whatever its origin", async () => {
    const request = search();
    request.headers.delete("cookie");
    expect(
      await sent({ origin: FOREIGN, authorization: "Bearer avl_t" }, request)
    ).toEqual({ status: 200, forwarded: true });
  });

  test("stops reading a body with no declared length at the size cap", async () => {
    const endless = function* () {
      for (;;) {
        yield new Uint8Array(65_536);
      }
    };
    expect(await streamed(endless())).toEqual(TOO_LARGE);
  });

  test("refuses a body longer than the length it declares", async () => {
    expect(
      await streamed(
        Array.from({ length: 17 }, () => new Uint8Array(65_536)),
        16
      )
    ).toEqual(TOO_LARGE);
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
    process.env.LEDGER_API_URL = LEDGER;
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

  test("defaults to the Ledger mounted on the API host", async () => {
    delete process.env.LEDGER_API_URL;
    const fetchSpy = spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("{}")
    );
    try {
      await proxyToLedgerApi({ request: search() });
      expect(String(fetchSpy.mock.calls[0]?.[0])).toBe(
        "https://api.avazal.com/ledger/v1/events.search?trace=1"
      );
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

describe("setup navigation", () => {
  for (const path of [
    "/api/ledger/github/setup?state=ledger_fixture",
    "/api/ledger/auth/oauth2/callback/github-ledger?state=fixture&code=fixture",
    "/api/ledger/slack/callback?state=fixture&code=fixture",
  ]) {
    test(`forwards ${path} without following the redirect or dropping cookies`, async () => {
      const upstream = new Response(null, {
        status: 303,
        headers: {
          "cache-control": "no-store",
          location: "/sources?github=connected",
        },
      });
      upstream.headers.append("set-cookie", "github_state=; Path=/; Max-Age=0");
      upstream.headers.append("set-cookie", "github_result=ok; Path=/; Secure");

      const { response, call } = await proxied(
        proxyToLedgerSetup,
        new Request(`${SITE}${path}`, {
          headers: {
            cookie: SESSION,
            "sec-fetch-mode": "navigate",
            "sec-fetch-site": "cross-site",
          },
        }),
        upstream
      );

      expect(String(call?.[0])).toBe(`${LEDGER}${path}`);
      expect(call?.[1]?.redirect).toBe("manual");
      expect(new Headers(call?.[1]?.headers).get("cookie")).toBe(SESSION);
      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe(
        "/sources?github=connected"
      );
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.getSetCookie()).toEqual(
        upstream.headers.getSetCookie()
      );
    });
  }
});
