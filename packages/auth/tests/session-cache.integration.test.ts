import { expect } from "bun:test";
import { Auth } from "@avazal/auth";
import { Membership } from "@avazal/auth/membership/membership";
import { Database } from "@avazal/db/client";
import { session as sessionTable } from "@avazal/db/schema";
import { queriesSoFar } from "@avazal/db-client/database-activity";
import { OrganizationId, UserId } from "@avazal/schema/principal";
import { browserSession, signUp } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option, Schema } from "effect";
import { API_ORIGIN, authHarness, WEB_ORIGIN } from "./auth-test-layer";

const REQUESTS = 5;

const Harness = authHarness({ passwordSignIn: true });

const decodeUserId = Schema.decodeUnknownSync(UserId);
const decodeOrganizationId = Schema.decodeUnknownOption(OrganizationId);

const signedIn = Effect.gen(function* () {
  const auth = yield* Auth;
  const browser = browserSession(
    (request) => auth.handler(request),
    API_ORIGIN,
    WEB_ORIGIN
  );
  yield* signUp(browser, "owner@example.com");
  const headers = () => new Headers({ cookie: browser.jar.header() });
  const authenticate = (query?: { disableCookieCache: boolean }) =>
    Effect.gen(function* () {
      const found = yield* Effect.promise(() =>
        auth.api.getSession({ headers: headers(), query })
      );
      if (found === null) {
        return Option.none();
      }
      const membership = yield* Membership;
      return yield* membership.resolve(
        decodeUserId(found.user.id),
        decodeOrganizationId(found.session.activeOrganizationId)
      );
    });
  yield* authenticate();
  yield* Effect.promise(() =>
    browser.post("/api/auth/sign-in/email", {
      email: "owner@example.com",
      password: "correct-horse-battery",
    })
  );
  return { auth, authenticate, browser, headers };
});

const readsDuring = <A, E, R>(work: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const before = yield* queriesSoFar;
    const result = yield* work;
    return { reads: (yield* queriesSoFar) - before, result };
  });

const repeated = <A, E, R>(request: Effect.Effect<A, E, R>) =>
  readsDuring(Effect.all(Array.from({ length: REQUESTS }, () => request)));

it.live(Harness, 60_000)("session cookie cache", (it) => {
  it.effect("authenticated requests read only the member row", () =>
    Effect.gen(function* () {
      const { authenticate } = yield* signedIn;
      const cached = yield* repeated(authenticate());
      const uncached = yield* repeated(
        authenticate({ disableCookieCache: true })
      );
      expect(cached.result.every(Option.isSome)).toBe(true);
      expect(uncached.result).toEqual(cached.result);
      expect(cached.reads / REQUESTS).toBe(1);
      expect(uncached.reads / REQUESTS).toBe(3);
    })
  );

  it.effect("session validation alone issues no reads", () =>
    Effect.gen(function* () {
      const { auth, headers } = yield* signedIn;
      const { reads, result } = yield* repeated(
        Effect.promise(() => auth.api.getSession({ headers: headers() }))
      );
      expect(reads).toBe(0);
      expect(result.every((found) => found?.user.email)).toBe(true);
    })
  );

  it.effect("a revoked session stays valid only from the cached cookie", () =>
    Effect.gen(function* () {
      const { auth, headers } = yield* signedIn;
      const db = yield* Database;
      yield* Effect.promise(() => db.delete(sessionTable));
      const cached = yield* Effect.promise(() =>
        auth.api.getSession({ headers: headers() })
      );
      const authoritative = yield* Effect.promise(() =>
        auth.api.getSession({
          headers: headers(),
          query: { disableCookieCache: true },
        })
      );
      expect(cached?.user.email).toBe("owner@example.com");
      expect(authoritative).toBeNull();
    })
  );

  it.effect(
    "a session healed to an organization is seen at once by a client still caching it without one",
    () =>
      Effect.gen(function* () {
        const { auth, browser, headers } = yield* signedIn;
        const db = yield* Database;
        const [row] = yield* Effect.promise(() =>
          db
            .update(sessionTable)
            .set({ activeOrganizationId: null })
            .returning({ organizationId: sessionTable.activeOrganizationId })
        );
        const organizationId = (yield* Effect.promise(() =>
          auth.api.getSession({
            headers: headers(),
            query: { disableCookieCache: true },
          })
        ))?.session.activeOrganizationId;
        expect(row?.organizationId).toBeNull();
        expect(organizationId).toBeNull();
        yield* Effect.promise(() =>
          browser.get("/api/auth/get-session?disableCookieCache=true")
        );
        const owner = yield* Effect.promise(() =>
          db.query.member.findFirst({ columns: { organizationId: true } })
        );
        yield* Effect.promise(() =>
          auth.api.setActiveOrganization({
            headers: headers(),
            body: { organizationId: owner?.organizationId },
          })
        );
        const next = yield* Effect.promise(() =>
          auth.api.getSession({ headers: headers() })
        );
        expect(next?.session.activeOrganizationId).toBe(owner?.organizationId);
      })
  );

  it.effect("signing out clears the cached session on that client", () =>
    Effect.gen(function* () {
      const { auth, browser, headers } = yield* signedIn;
      yield* Effect.promise(() => browser.post("/api/auth/sign-out", {}));
      const after = yield* Effect.promise(() =>
        auth.api.getSession({ headers: headers() })
      );
      expect(after).toBeNull();
    })
  );
});
