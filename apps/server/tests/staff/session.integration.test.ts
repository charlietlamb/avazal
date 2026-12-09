import { expect } from "bun:test";
import { Auth } from "@avazal/auth";
import { Database } from "@avazal/db/client";
import { user } from "@avazal/db/schema";
import { signUp } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Redacted } from "effect";
import { staffAuth } from "../../src/staff/access";
import {
  APP_ORIGIN,
  APP_SIGN_IN,
  SESSION_HANDOFF,
  STAFF_ORIGIN,
} from "../../src/staff/config";
import { withStaff } from "../../src/staff/route";
import { apiWithoutWorker } from "../api-client";
import { authSession } from "../worker/worker-harness";

const tokenField = /name="token" value="([^"]+)"/;

it.live(apiWithoutWorker(), 60_000)("staff app session", (it) => {
  it.effect(
    "reuses a verified session, consumes its handoff once, and revokes it on sign-out",
    () =>
      Effect.gen(function* () {
        const auth = yield* Auth;
        const db = yield* Database;
        const browser = yield* authSession;
        const email = "staff@avazal.com";
        yield* signUp(browser, email);
        yield* Effect.promise(() =>
          db
            .update(user)
            .set({ emailVerified: true })
            .where(eq(user.email, email))
        );
        const appHeaders = { cookie: browser.jar.header() };
        const api = staffAuth(auth.api);
        const fetch = withStaff(
          {
            api,
            config: {
              database: Redacted.make("unused"),
              cursorKey: Buffer.alloc(32),
            },
            now: () => new Date("2026-11-03T12:00:00Z"),
            audit: async () => undefined,
            read: async () => undefined,
          },
          auth.handler
        );

        yield* Effect.promise(async () => {
          const source = await fetch(
            new Request(APP_SIGN_IN, { headers: appHeaders })
          );
          expect(source.status).toBe(200);
          const token = (await source.text()).match(tokenField)?.[1];
          expect(token).toBeDefined();

          const redeem = () =>
            fetch(
              new Request(`${STAFF_ORIGIN}${SESSION_HANDOFF}`, {
                method: "POST",
                headers: { origin: APP_ORIGIN },
                body: new URLSearchParams({ token: token ?? "" }),
              })
            );
          const first = await redeem();
          expect(first.status).toBe(303);
          const cookies = first.headers.getSetCookie();
          expect(cookies.length).toBeGreaterThan(0);
          expect(
            cookies.every((cookie) => !cookie.toLowerCase().includes("domain="))
          ).toBe(true);
          const headers = {
            cookie: cookies.map((cookie) => cookie.split(";")[0]).join("; "),
          };
          const fresh = (headers: HeadersInit) =>
            auth.api.getSession({
              headers: new Headers(headers),
              query: { disableCookieCache: true },
            });
          const appSession = await fresh(appHeaders);
          const staffSession = await fresh(headers);
          expect(appSession?.session.id).toBeDefined();
          expect(staffSession?.session.id).toBe(appSession?.session.id);
          expect((await redeem()).status).toBe(403);
          expect(
            (await fetch(new Request(STAFF_ORIGIN, { headers }))).status
          ).toBe(503);

          const signedOut = await fetch(
            new Request(`${STAFF_ORIGIN}/staff/sign-out`, {
              method: "POST",
              headers: { ...headers, origin: STAFF_ORIGIN },
            })
          );
          expect(signedOut.status).toBe(303);
          expect(await fresh(appHeaders)).toBeNull();
          expect(
            (await fetch(new Request(STAFF_ORIGIN, { headers }))).headers.get(
              "location"
            )
          ).toBe(APP_SIGN_IN);

          const { baseURL } = await auth.$context;
          for (const [path, method] of [
            ["generate", "GET"],
            ["verify", "POST"],
          ] as const) {
            const response = await auth.handler(
              new Request(`${baseURL}/one-time-token/${path}`, { method })
            );
            expect(response.status).toBe(404);
          }
        });
      })
  );
});
