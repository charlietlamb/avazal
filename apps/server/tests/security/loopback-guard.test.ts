import { describe, expect, test } from "bun:test";
import {
  isLoopbackRequest,
  onlyFromLoopback,
} from "../../src/routes/dev/loopback-guard";

const SIGN_IN = "/api/dev/sign-in";

const devRequest = (
  url: string,
  headers: Readonly<Record<string, string>> = {}
): Request => new Request(url, { method: "POST", headers });

describe("isLoopbackRequest", () => {
  test("accepts the web app on localhost proxying to the server", () => {
    expect(
      isLoopbackRequest(
        devRequest(`http://127.0.0.1:3003${SIGN_IN}`, {
          origin: "http://localhost:3005",
          "x-forwarded-host": "localhost:3005",
        })
      )
    ).toBe(true);
  });

  test("accepts IPv6 loopback and requests without an Origin", () => {
    expect(isLoopbackRequest(devRequest(`http://[::1]:3003${SIGN_IN}`))).toBe(
      true
    );
  });

  test("accepts RFC 6761 .localhost names such as the e2e product hosts", () => {
    expect(
      isLoopbackRequest(
        devRequest(`http://api.localhost:3003${SIGN_IN}`, {
          origin: "http://www.localhost:3005",
          "x-forwarded-host": "www.localhost:3005",
        })
      )
    ).toBe(true);
  });

  test("rejects a public host that only contains localhost", () => {
    expect(
      isLoopbackRequest(
        devRequest(`http://127.0.0.1:3003${SIGN_IN}`, {
          origin: "http://www.localhost.evil.test",
          "x-forwarded-host": "evillocalhost:3005",
        })
      )
    ).toBe(false);
  });

  test("rejects a tunnel host forwarded by the web proxy", () => {
    expect(
      isLoopbackRequest(
        devRequest(`http://127.0.0.1:3003${SIGN_IN}`, {
          origin: "https://abc.trycloudflare.com",
          "x-forwarded-host": "abc.trycloudflare.com",
        })
      )
    ).toBe(false);
  });

  test("rejects a tunnel Host reaching the server directly", () => {
    expect(
      isLoopbackRequest(
        devRequest(`http://127.0.0.1:3003${SIGN_IN}`, {
          host: "abc.trycloudflare.com",
        })
      )
    ).toBe(false);
  });

  test("rejects a forged Origin even when the Host is loopback", () => {
    expect(
      isLoopbackRequest(
        devRequest(`http://localhost:3003${SIGN_IN}`, {
          origin: "https://evil.example",
          "x-forwarded-host": "localhost:3005",
        })
      )
    ).toBe(false);
  });

  test("rejects an opaque null Origin", () => {
    expect(
      isLoopbackRequest(
        devRequest(`http://localhost:3003${SIGN_IN}`, { origin: "null" })
      )
    ).toBe(false);
  });

  test("rejects a tunnel that rewrites Host to localhost but names the client", () => {
    expect(
      isLoopbackRequest(
        devRequest(`http://localhost:3003${SIGN_IN}`, {
          "x-forwarded-host": "localhost:3005",
          "cf-connecting-ip": "203.0.113.7",
        })
      )
    ).toBe(false);
  });

  test("rejects a loopback hostname smuggled into a longer domain", () => {
    expect(
      isLoopbackRequest(
        devRequest(`http://localhost.evil.example${SIGN_IN}`, {
          origin: "http://localhost.evil.example",
        })
      )
    ).toBe(false);
  });
});

describe("onlyFromLoopback", () => {
  const guarded = onlyFromLoopback(() =>
    Promise.resolve(new Response("signed in"))
  );

  test("runs the dev route for local requests", async () => {
    const response = await guarded(
      devRequest(`http://localhost:3003${SIGN_IN}`)
    );
    expect(await response.text()).toBe("signed in");
  });

  test("refuses tunnelled requests with 403", async () => {
    const response = await guarded(
      devRequest(`http://localhost:3003${SIGN_IN}`, {
        "x-forwarded-host": "abc.trycloudflare.com",
      })
    );
    expect(response.status).toBe(403);
  });
});
