import { describe, expect, mock, test } from "bun:test";
import { ConfigProvider, Effect } from "effect";
import { previewAuthConfig, previewSignIn } from "../scripts/preview-auth";

const config = {
  server: "http://127.0.0.1:4000",
  origin: "http://127.0.0.1:3000",
};
const request = {
  method: "GET",
  url: "/chat?channel=general",
  headers: { accept: "text/html" },
};
const signedIn = () =>
  new Response(null, {
    headers: {
      "set-cookie": "better-auth.session_token=test; HttpOnly; Path=/",
    },
  });
const configured = (overrides: Record<string, string> = {}) =>
  Effect.runPromise(
    previewAuthConfig.pipe(
      Effect.withConfigProvider(
        ConfigProvider.fromMap(
          new Map(
            Object.entries({
              AVAZAL_PREVIEW: "true",
              DEV_SANDBOX: "true",
              NODE_ENV: "development",
              AUTH_SERVER_URL: config.server,
              BETTER_AUTH_URL: config.origin,
              ...overrides,
            })
          )
        )
      )
    )
  );

describe("preview auth", () => {
  test("is opt-in and refuses production or remote backends", async () => {
    expect(await configured({ AVAZAL_PREVIEW: "false" })).toBeNull();
    expect(await configured()).toEqual(config);
    expect(
      await configured({ AUTH_SERVER_URL: "http://api.localhost:4000" })
    ).toEqual({ ...config, server: "http://api.localhost:4000" });
    for (const overrides of [
      { AUTH_SERVER_URL: "http://api.localhost.evil.com" },
      { NODE_ENV: "production" },
      { DEV_SANDBOX: "false" },
      { AUTH_SERVER_URL: "https://api.avazal.com" },
      { BETTER_AUTH_URL: "https://avazal.com" },
    ]) {
      await expect(configured(overrides)).rejects.toThrow();
    }
  });

  test("signs a fresh browser in with a normal cookie and preserves its route", async () => {
    const send = mock(async () => signedIn());
    const result = await Effect.runPromise(
      previewSignIn(request, config, send)
    );
    expect(result?.location).toBe(request.url);
    expect(result?.cookies).toHaveLength(1);
    expect(send.mock.calls).toHaveLength(1);
  });

  test("keeps an existing authenticated session", async () => {
    const send = mock(async () => Response.json({ user: { id: "test-user" } }));
    const result = await Effect.runPromise(
      previewSignIn(
        {
          ...request,
          headers: { ...request.headers, cookie: "session=existing" },
        },
        config,
        send
      )
    );
    expect(result).toBeNull();
    expect(send.mock.calls).toHaveLength(1);
  });

  test("replaces an expired session without forwarding browser origin headers", async () => {
    const calls: { url: URL; init: RequestInit }[] = [];
    const result = await Effect.runPromise(
      previewSignIn(
        {
          ...request,
          headers: {
            ...request.headers,
            cookie: "session=expired",
            origin: "https://preview.example",
            "x-forwarded-for": "203.0.113.1",
          },
        },
        config,
        (url, init) => {
          calls.push({ url, init });
          return Promise.resolve(
            calls.length === 1 ? Response.json(null) : signedIn()
          );
        }
      )
    );
    expect(result?.cookies).toHaveLength(1);
    expect(calls[1]?.url.href).toBe(`${config.server}/api/dev/sign-in`);
    expect(calls[1]?.init.headers).toEqual({ origin: config.origin });
  });

  test("leaves assets, API calls and unsafe redirect paths alone", async () => {
    const send = mock(async () => signedIn());
    for (const change of [
      { method: "POST" },
      { headers: { accept: "application/json" } },
      { url: "/api/auth/get-session" },
      { url: "/v1/chat" },
      { url: "//example.com" },
      { url: "/\\example.com" },
    ]) {
      expect(
        await Effect.runPromise(
          previewSignIn({ ...request, ...change }, config, send)
        )
      ).toBeNull();
    }
    expect(send.mock.calls).toHaveLength(0);
  });

  test("fails closed on unavailable auth or missing cookies", async () => {
    for (const response of [
      new Response(null, { status: 503 }),
      new Response(null),
    ]) {
      await expect(
        Effect.runPromise(
          previewSignIn(request, config, () => Promise.resolve(response))
        )
      ).rejects.toThrow("Preview test-account sign-in failed");
    }
  });
});
