import { expect, test } from "bun:test";
import { ConfigProvider, Effect, Option, Redacted } from "effect";
import type { StaffAuth } from "../../src/staff/access";
import {
  APP_ORIGIN,
  APP_SIGN_IN,
  STAFF_ORIGIN,
  staffDatabase,
} from "../../src/staff/config";
import { withStaff } from "../../src/staff/route";

const fallback = async () => new Response("main app");
const denied = async () => new Response(null, { status: 403 });

const makeHandler = (
  email?: string,
  emailVerified = true,
  start: StaffAuth["start"] = denied
) => {
  let reads = 0;
  const actions: unknown[] = [];
  const api: StaffAuth = {
    user: async () => (email ? { email, emailVerified } : undefined),
    start,
    accept: denied,
    signOut: denied,
    issue: async () => ({ token: "t".repeat(32) }),
  };
  const fetch = withStaff(
    {
      api,
      config: {
        database: Redacted.make("unused"),
        cursorKey: Buffer.alloc(32),
      },
      now: () => new Date("2026-11-03T12:00:00Z"),
      audit: (...event) => {
        actions.push(event);
        return Promise.resolve();
      },
      read: () => {
        reads += 1;
        return Promise.resolve(undefined);
      },
    },
    fallback
  );
  return { actions, fetch, reads: () => reads };
};

test("the restricted database URL is the only staff-specific setting", async () => {
  for (const [value, enabled] of [
    [undefined, false],
    ["not-a-connection-string", false],
    ["postgresql://localhost/test", true],
  ] as const) {
    const entries = value ? [["STAFF_DATABASE_URL", value] as const] : [];
    const config = ConfigProvider.fromMap(new Map(entries));
    expect(
      Option.isSome(
        await Effect.runPromise(
          Effect.withConfigProvider(staffDatabase, config)
        )
      )
    ).toBe(enabled);
  }
  const disabled = withStaff(undefined, fallback);
  expect((await disabled(new Request(STAFF_ORIGIN))).status).toBe(503);
});

test("admin dispatch requires its actual host, not forwarded host", async () => {
  const { fetch } = makeHandler();
  const headers = { "x-forwarded-host": "admin.avazal.com" };
  expect(
    await (
      await fetch(new Request("https://api.avazal.com", { headers }))
    ).text()
  ).toBe("main app");
  expect(
    (
      await fetch(
        new Request("https://api.avazal.com/staff/style.css", { headers })
      )
    ).status
  ).toBe(404);
  expect(
    (
      await fetch(
        new Request(STAFF_ORIGIN, { headers: { host: "api.avazal.com" } })
      )
    ).status
  ).toBe(404);
});

test("signed-out requests redirect to the app without reading data", async () => {
  const { fetch, reads } = makeHandler();
  for (const path of [
    "/",
    "/?page=opaque",
    "/staff",
    "/staff/style.css",
    "/staff/data",
  ]) {
    const result = await fetch(new Request(`${STAFF_ORIGIN}${path}`));
    expect(result.status).toBe(303);
    expect(result.headers.get("location")).toBe(APP_SIGN_IN);
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect(await result.text()).toBe("");
  }
  expect(reads()).toBe(0);
});

test.each([
  ["staff@example.com", true],
  ["staff@sub.avazal.com", true],
  ["staff@avazal.com.example", true],
  ["staff@notavazal.com", true],
  ["staff@avazal.com@elsewhere.test", true],
  ["staff@elsewhere.test@avazal.com", true],
  ["staff name@avazal.com", true],
  ["avazal.com", true],
  ["staff@avazal.com", false],
])("%s (verified=%s) cannot read any staff surface", async (email, verified) => {
  const { fetch, reads } = makeHandler(email, verified);
  for (const url of [
    STAFF_ORIGIN,
    `${STAFF_ORIGIN}/staff/style.css`,
    APP_SIGN_IN,
  ]) {
    expect((await fetch(new Request(url))).status).toBe(403);
  }
  expect(reads()).toBe(0);
});

test("a verified case-insensitive, exact company domain reaches metrics", async () => {
  const { fetch, reads, actions } = makeHandler("staff@AVAZAL.COM");
  const response = await fetch(new Request(STAFF_ORIGIN));
  expect(response.status).toBe(503);
  expect(await response.text()).toContain("Dashboard unavailable");
  expect(reads()).toBe(1);
  expect(actions).toEqual([["read", true]]);
});

test("only the app origin can submit a session handoff", async () => {
  const { fetch, reads } = makeHandler();
  const result = await fetch(
    new Request(`${STAFF_ORIGIN}/staff/session`, {
      method: "POST",
      headers: { origin: "https://other.avazal.com" },
      body: "token=invalid",
    })
  );
  expect(result.status).toBe(403);
  expect(reads()).toBe(0);
});

test("Google sign-in starts only from the app origin and rejects other destinations", async () => {
  let starts = 0;
  const { fetch, reads } = makeHandler(undefined, true, () => {
    starts += 1;
    return Promise.resolve(
      new Response(null, {
        headers: { location: "https://accounts.google.com.example/sign-in" },
      })
    );
  });
  const start = (origin: string) =>
    fetch(new Request(APP_SIGN_IN, { method: "POST", headers: { origin } }));
  expect((await start(STAFF_ORIGIN)).status).toBe(403);
  expect(starts).toBe(0);
  expect((await start(APP_ORIGIN)).status).toBe(503);
  expect(starts).toBe(1);
  expect(reads()).toBe(0);
});
