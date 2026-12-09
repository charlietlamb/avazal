import { expect, mock, test } from "bun:test";
import {
  PRODUCT_ACTIVITY_PATH,
  PRODUCT_ORIGIN,
} from "@avazal/schema/analytics/product-activity";
import { Redacted } from "effect";
import { productActivity } from "../../src/routes/product-activity";

const headers = {
  origin: PRODUCT_ORIGIN,
  "sec-fetch-site": "same-origin",
  cookie: "session=private",
  referer: `${PRODUCT_ORIGIN}/w/private-workspace/private-thread`,
  "user-agent": "private-client",
  "x-forwarded-for": "192.0.2.1",
};
const event = (body: unknown, overrides: Record<string, string> = {}) =>
  new Request(`https://api.avazal.com${PRODUCT_ACTIVITY_PATH}`, {
    method: "POST",
    headers: { ...headers, ...overrides },
    body: JSON.stringify(body),
  });

test("only the allowlisted surface reaches Databuddy, never inbound request context", async () => {
  const calls: { url: string; body: unknown; headers: Headers }[] = [];
  const send = (input: string, init: RequestInit) => {
    calls.push({
      url: input,
      body: JSON.parse(String(init.body)),
      headers: new Headers(init.headers),
    });
    return Promise.resolve(new Response(null, { status: 204 }));
  };
  const authorized = mock((incoming: Headers) =>
    Promise.resolve(incoming.has("cookie"))
  );
  const fetch = productActivity(
    { key: Redacted.make("test-key"), websiteId: "product-only" },
    authorized,
    send
  );

  expect((await fetch(event("workspace"))).status).toBe(204);
  expect((await fetch(event("ledger"))).status).toBe(204);
  expect(
    calls.map(({ url, body, headers: outgoing }) => ({
      url,
      body,
      headers: Object.fromEntries(outgoing),
    }))
  ).toEqual(
    ["workspace", "ledger"].map((surface) => ({
      url: "https://basket.databuddy.cc/track",
      body: {
        websiteId: "product-only",
        name: "authenticated_app_view",
        properties: { surface },
      },
      headers: {
        "content-type": "application/json",
        authorization: "Bearer test-key",
      },
    }))
  );

  expect((await fetch(event({ surface: "workspace" }))).status).toBe(400);
  expect((await fetch(event("admin"))).status).toBe(400);
  expect((await fetch(event("x".repeat(33)))).status).toBe(413);
  expect(
    (await fetch(event("ledger", { origin: "https://admin.avazal.com" })))
      .status
  ).toBe(403);
  expect(
    (await fetch(event("ledger", { "sec-fetch-site": "same-site" }))).status
  ).toBe(403);
  expect((await fetch(event("ledger", { "sec-gpc": "1" }))).status).toBe(204);
  expect((await fetch(event("ledger", { dnt: "1" }))).status).toBe(204);
  expect(authorized).toHaveBeenCalledTimes(2);
  authorized.mockResolvedValueOnce(false);
  expect((await fetch(event("ledger"))).status).toBe(401);
  authorized.mockRejectedValueOnce(new Error("session unavailable"));
  expect((await fetch(event("ledger"))).status).toBe(401);
  expect(calls).toHaveLength(2);
});
