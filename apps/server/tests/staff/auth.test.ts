import { describe, expect, test } from "bun:test";
import { ConfigProvider, Effect, Option, Redacted } from "effect";
import { generateKeyPair, SignJWT } from "jose";
import {
  STAFF_ORIGIN,
  type StaffConfig,
  staffConfig,
} from "../../src/staff/config";
import {
  startGoogleSignIn,
  verifiedGoogleSubject,
} from "../../src/staff/google";
import { withStaff } from "../../src/staff/route";
import { newSession } from "../../src/staff/session";

const now = new Date("2026-11-03T12:00:00Z");
const subject = "100000000000000000001";
const config: StaffConfig = {
  allowed: new Set([subject]),
  clientId: "test.apps.googleusercontent.com",
  clientSecret: Redacted.make("fake"),
  database: Redacted.make("postgresql://localhost/test"),
  key: Buffer.alloc(32, 12),
};
const fallback = async () => new Response("main app");
const makeHandler = (current = config, time = now) => {
  let reads = 0;
  const actions: unknown[] = [];
  const fetch = withStaff(
    {
      config: current,
      now: () => time,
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

describe("staff boundary", () => {
  test("fails closed unless all staff settings are valid", async () => {
    const settings = new Map([
      ["STAFF_GOOGLE_CLIENT_ID", config.clientId],
      ["STAFF_GOOGLE_CLIENT_SECRET", "fake"],
      ["STAFF_GOOGLE_SUBJECTS", subject],
      ["STAFF_SESSION_KEY", config.key.toString("hex")],
      ["STAFF_DATABASE_URL", "postgresql://localhost/test"],
    ]);
    const load = () =>
      Effect.runPromise(
        Effect.withConfigProvider(staffConfig, ConfigProvider.fromMap(settings))
      );
    expect(Option.isSome(await load())).toBe(true);
    for (const [key, value] of [...settings]) {
      settings.delete(key);
      expect(Option.isNone(await load())).toBe(true);
      settings.set(key, value);
    }
    for (const [key, invalid] of [
      ["STAFF_GOOGLE_SUBJECTS", "example@avazal.com"],
      ["STAFF_DATABASE_URL", "not-a-connection-string"],
    ] as const) {
      const valid = settings.get(key) ?? "";
      settings.set(key, invalid);
      expect(Option.isNone(await load())).toBe(true);
      settings.set(key, valid);
    }
    expect(
      (await withStaff(undefined, fallback)(new Request(STAFF_ORIGIN))).status
    ).toBe(503);
  });

  test("does not dispatch admin paths on other hosts or trust forwarded host", async () => {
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
          new Request("https://api.avazal.com/staff/callback", { headers })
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
    expect(
      (await fetch(new Request(`${STAFF_ORIGIN}/api/auth/get-session`))).status
    ).toBe(404);
  });

  test("checks staff authorization before each read and denies expired or offboarded sessions", async () => {
    const allowed = makeHandler();
    const cookie = (await newSession(config, subject, now)).split(";")[0] ?? "";
    const request = (value: string) =>
      new Request(STAFF_ORIGIN, { headers: { cookie: value } });
    const unauthenticated = await allowed.fetch(
      request("better-auth.session_token=owner")
    );
    expect(await unauthenticated.text()).toContain("Staff sign-in");
    expect(allowed.reads()).toBe(0);
    expect((await allowed.fetch(request(cookie))).status).toBe(503);
    expect(allowed.actions).toEqual([
      ["read", false, undefined],
      ["read", true, subject],
    ]);
    for (const rejected of [
      makeHandler({ ...config, allowed: new Set() }),
      makeHandler(config, new Date(now.getTime() + 900_000)),
    ]) {
      expect(await (await rejected.fetch(request(cookie))).text()).toContain(
        "Staff sign-in"
      );
      expect(rejected.reads()).toBe(0);
    }
  });

  test("an unrelated callback cannot clear an existing staff session or flow", async () => {
    const { fetch } = makeHandler();
    const session = (await newSession(config, subject, now)).split(";")[0];
    const flow = startGoogleSignIn(config).cookie.split(";")[0];
    const response = await fetch(
      new Request(
        `${STAFF_ORIGIN}/staff/callback?code=unrelated&state=invalid`,
        {
          headers: { cookie: `${session}; ${flow}` },
        }
      )
    );
    expect(response.status).toBe(303);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  test("requires exact origin to change authentication state and uses host-only cookies", async () => {
    const { fetch } = makeHandler();
    const request = (origin: string) =>
      new Request(`${STAFF_ORIGIN}/staff/sign-in`, {
        method: "POST",
        headers: { origin },
      });
    expect((await fetch(request("https://www.avazal.com"))).status).toBe(403);
    const begin = await fetch(request(STAFF_ORIGIN));
    expect(begin.status).toBe(303);
    const cookie = begin.headers.get("set-cookie");
    expect(cookie).toContain("__Host-");
    expect(cookie).toContain(
      "Path=/; Max-Age=300; HttpOnly; Secure; SameSite=Lax"
    );
    expect(cookie).not.toContain("Domain=");
    expect(begin.headers.get("cache-control")).toBe("no-store");
    const location = new URL(begin.headers.get("location") ?? "");
    expect(location.origin).toBe("https://accounts.google.com");
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(location.searchParams.get("redirect_uri")).toBe(
      `${STAFF_ORIGIN}/staff/callback`
    );
  });
});

test("Google identity is bound to issuer, client, nonce, verified company domain and immutable subject", async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const nonce =
    new URL(startGoogleSignIn(config).location).searchParams.get("nonce") ?? "";
  const signed = (claims: Record<string, unknown>) =>
    new SignJWT({
      iss: "https://accounts.google.com",
      aud: config.clientId,
      nonce,
      hd: "avazal.com",
      email: "employee@avazal.com",
      email_verified: true,
      sub: subject,
      iat: now.getTime() / 1000,
      exp: now.getTime() / 1000 + 300,
      ...claims,
    })
      .setProtectedHeader({ alg: "RS256" })
      .sign(privateKey);
  const verify = async (claims: Record<string, unknown>) =>
    verifiedGoogleSubject(
      config,
      await signed(claims),
      nonce,
      now,
      async () => publicKey
    );
  expect(await verify({})).toBe(subject);
  for (const claims of [
    { sub: "100000000000000000002" },
    { email_verified: false },
    { email: "employee@sub.avazal.com" },
    { email: "employee@avazal.com.invalid" },
    { hd: "unrelated.example" },
    { nonce: "different" },
    { azp: "different-client" },
  ]) {
    expect(await verify(claims)).toBeUndefined();
  }
  await expect(verify({ iss: "https://issuer.example" })).rejects.toThrow();
  await expect(verify({ aud: "different-client" })).rejects.toThrow();
});
