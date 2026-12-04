import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { ledgerProxyHandlers, proxyToLedger } from "./ledger-proxy";

const LEDGER = "http://127.0.0.1:3200";
const previous = process.env.LEDGER_API_ORIGIN;

afterEach(() => {
  if (previous === undefined) {
    delete process.env.LEDGER_API_ORIGIN;
  } else {
    process.env.LEDGER_API_ORIGIN = previous;
  }
});

const proxied = async (request: Request, upstream: Response) => {
  process.env.LEDGER_API_ORIGIN = LEDGER;
  const fetchSpy = spyOn(globalThis, "fetch").mockResolvedValue(upstream);
  try {
    const response = await proxyToLedger({ request });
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
    const upstream = new Response("{}", {
      status: 302,
      headers: { location: "/oauth/ledger?sig=1" },
    });
    upstream.headers.append("set-cookie", "avazal.session_token=x; Path=/");
    upstream.headers.append("set-cookie", "avazal.session_data=y; Path=/");
    const { response, call } = await proxied(
      new Request(
        "https://www.avazal.com/api/ledger/auth/oauth2/authorize?client_id=c",
        { headers: { cookie: "avazal.session_token=s" } }
      ),
      upstream
    );
    expect(String(call?.[0])).toBe(
      `${LEDGER}/api/ledger/auth/oauth2/authorize?client_id=c`
    );
    expect(new Headers(call?.[1]?.headers).get("cookie")).toBe(
      "avazal.session_token=s"
    );
    expect(call?.[1]?.mode).toBe("same-origin");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/oauth/ledger?sig=1");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  test("fails closed when the ledger API is not configured", async () => {
    delete process.env.LEDGER_API_ORIGIN;
    const response = await proxyToLedger({
      request: new Request(
        "https://www.avazal.com/api/ledger/auth/oauth2/token",
        {
          method: "POST",
        }
      ),
    });
    expect(response.status).toBe(500);
  });
});
