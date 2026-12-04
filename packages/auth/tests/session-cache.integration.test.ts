import { expect } from "bun:test";
import { Auth, AuthLive } from "@avazal/auth";
import { AccountHooks } from "@avazal/auth/account-hooks";
import { AuthConfig } from "@avazal/auth/config";
import {
  MemberAccounts,
  MemberLifecycleLive,
} from "@avazal/auth/membership/member-lifecycle";
import { Membership, MembershipLive } from "@avazal/auth/membership/membership";
import { OrganizationBrand } from "@avazal/auth/organizations/organization-brand";
import { OrganizationDeletion } from "@avazal/auth/organizations/organization-deletion";
import { BillingOff } from "@avazal/billing/ports/billing";
import { Database } from "@avazal/db/client";
import { session as sessionTable } from "@avazal/db/schema";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { queriesSoFar } from "@avazal/db-client/database-activity";
import { EmailLive } from "@avazal/email";
import { EmailConfig } from "@avazal/email/config";
import { OrganizationId, UserId } from "@avazal/schema/principal";
import { loopbackOrigins } from "@avazal/schema/public/loopback-origins";
import { browserSession, signUp } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Option, Redacted, Schema } from "effect";

const API_ORIGIN = "http://127.0.0.1:3003";
const WEB_ORIGIN = "http://localhost:3005";
const REQUESTS = 5;

const AuthTest = AuthLive.pipe(
  Layer.provide(EmailLive),
  Layer.provide(
    Layer.mergeAll(
      Layer.succeed(AuthConfig, {
        github: undefined,
        gmail: undefined,
        google: undefined,
        secret: Redacted.make("test-secret-at-least-32-characters-long"),
        trustedOrigins: [WEB_ORIGIN],
        url: API_ORIGIN,
        origins: loopbackOrigins(API_ORIGIN),
      }),
      Layer.succeed(EmailConfig, {
        apiKey: Option.none(),
        appName: "Avazal",
        from: "Avazal <test@example.com>",
      }),
      Layer.succeed(AccountHooks, {
        onLinked: () => Promise.resolve(),
        onUnlinking: () => Promise.resolve(),
        onUpdated: () => Promise.resolve(),
      }),
      BillingOff,
      Layer.succeed(OrganizationDeletion, {
        beforeDelete: () => Promise.resolve(),
      }),
      Layer.succeed(OrganizationBrand, { lookup: () => Effect.succeedNone }),
      MemberLifecycleLive.pipe(
        Layer.provide(
          Layer.succeed(MemberAccounts, { deactivate: () => Effect.void })
        )
      )
    )
  )
);

const Harness = MembershipLive.pipe(
  Layer.provideMerge(AuthTest),
  Layer.provideMerge(TestDatabase)
);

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
