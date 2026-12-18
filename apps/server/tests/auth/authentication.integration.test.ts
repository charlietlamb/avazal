import { expect } from "bun:test";
import { Membership } from "@avazal/auth/membership/membership";
import { Database } from "@avazal/db/client";
import {
  accessRequest,
  account,
  member,
  organization,
  session as sessionTable,
  user,
} from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { SLACK_SIGNIN_PROVIDER_ID } from "@avazal/slack/auth/scopes";
import { type Session, signUp } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { ApiHarness, apiClient } from "../api-client";
import { authSession } from "../worker/worker-harness";

const signedUp = (email: string) =>
  Effect.gen(function* () {
    const session = yield* authSession;
    yield* signUp(session, email);
    return session;
  });

const userId = (email: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, email))
        .then(([row]) => row?.id ?? "")
    )
  );

const activeOrganizations = (id: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ organizationId: sessionTable.activeOrganizationId })
        .from(sessionTable)
        .where(eq(sessionTable.userId, id))
        .then((rows) => rows.map((row) => row.organizationId))
    )
  );

const organizationsOf = (id: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ organizationId: member.organizationId, role: member.role })
        .from(member)
        .where(eq(member.userId, id))
    )
  );

const signInOnlyWithSlack = (id: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .update(account)
        .set({ providerId: SLACK_SIGNIN_PROVIDER_ID, accountId: `U_${id}` })
        .where(eq(account.userId, id))
    )
  );

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const sessionExpiry = (id: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ expiresAt: sessionTable.expiresAt })
        .from(sessionTable)
        .where(eq(sessionTable.userId, id))
        .then(([row]) => row?.expiresAt.getTime() ?? 0)
    )
  );

const expireSessionAt = (id: string, millis: number) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .update(sessionTable)
        .set({ expiresAt: new Date(millis) })
        .where(eq(sessionTable.userId, id))
    )
  );

const readUncached = (session: Session) =>
  Effect.promise(() =>
    session.get("/api/auth/get-session?disableCookieCache=true")
  );

const forgetOrganization = (id: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .update(sessionTable)
        .set({ activeOrganizationId: null })
        .where(eq(sessionTable.userId, id))
    )
  );

it.live(ApiHarness, 60_000)("authentication", (it) => {
  it.effect("a member's first call resolves their workspace and role", () =>
    Effect.gen(function* () {
      const browser = yield* signedUp("member@auth.test");
      const id = yield* userId("member@auth.test");
      expect(yield* organizationsOf(id)).toEqual([]);

      const call = yield* apiClient(browser);
      const first = yield* call("/v1/org/settings");
      const [home] = yield* organizationsOf(id);

      expect(first.status).toBe(200);
      expect(first.body.role).toBe("owner");
      expect(home?.role).toBe("owner");
      expect(yield* activeOrganizations(id)).toEqual([
        home?.organizationId ?? "missing",
      ]);
      expect((yield* call("/v1/org/settings")).body.role).toBe("owner");
      expect(yield* organizationsOf(id)).toHaveLength(1);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "a session pointing at an organization the user left heals to one they belong to",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const browser = yield* signedUp("mover@auth.test");
        const id = yield* userId("mover@auth.test");
        const call = yield* apiClient(browser);
        yield* call("/v1/org/settings");
        const [home] = yield* organizationsOf(id);
        yield* seedOrganization("left-behind");
        yield* Effect.promise(() =>
          db
            .update(sessionTable)
            .set({ activeOrganizationId: "org_left-behind" })
            .where(eq(sessionTable.userId, id))
        );

        const healed = yield* call("/v1/org/settings");

        expect(healed.status).toBe(200);
        expect(healed.body.role).toBe("owner");
        expect(yield* activeOrganizations(id)).toEqual([
          home?.organizationId ?? "missing",
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "signing in without opening an org route creates no workspace",
    () =>
      Effect.gen(function* () {
        const browser = yield* signedUp("guest@partner.test");
        const id = yield* userId("guest@partner.test");
        const current = yield* Effect.promise(() =>
          browser.get("/api/auth/get-session")
        );

        expect(current.status).toBe(200);
        expect(yield* organizationsOf(id)).toEqual([]);
        expect(yield* activeOrganizations(id)).toEqual([null]);
        const workspaces = yield* Effect.flatMap(Database, (db) =>
          Effect.promise(() =>
            db
              .select({ id: organization.id })
              .from(organization)
              .innerJoin(member, eq(member.organizationId, organization.id))
              .where(eq(member.userId, id))
          )
        );
        expect(workspaces).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a session that predates its workspace is healed on the first API call",
    () =>
      Effect.gen(function* () {
        const browser = yield* signedUp("stale@heal.test");
        const id = yield* userId("stale@heal.test");
        const call = yield* apiClient(browser);
        yield* call("/v1/org/settings");
        const [home] = yield* organizationsOf(id);
        yield* forgetOrganization(id);
        expect(yield* activeOrganizations(id)).toEqual([null]);

        const first = yield* call("/v1/org/settings");

        expect(first.status).toBe(200);
        expect(first.body.role).toBe("owner");
        expect(yield* activeOrganizations(id)).toEqual([
          home?.organizationId ?? "missing",
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a session whose user lost every membership gets a fresh workspace",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const browser = yield* signedUp("orphan@heal.test");
        const id = yield* userId("orphan@heal.test");
        const [lost] = yield* organizationsOf(id);
        yield* Effect.promise(() =>
          db.delete(member).where(eq(member.userId, id))
        );

        const call = yield* apiClient(browser);
        const healed = yield* call("/v1/mail/mailboxes");
        const memberships = yield* organizationsOf(id);

        expect(healed).toEqual({ status: 200, body: [] });
        expect(memberships.map(({ role }) => role)).toEqual(["owner"]);
        expect(memberships[0]?.organizationId).not.toBe(lost?.organizationId);
        expect(yield* activeOrganizations(id)).toEqual([
          memberships[0]?.organizationId ?? "missing",
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "parallel first calls from a user with no workspace create exactly one",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const browser = yield* signedUp("burst@heal.test");
        const id = yield* userId("burst@heal.test");
        yield* Effect.promise(() =>
          db.delete(member).where(eq(member.userId, id))
        );
        yield* forgetOrganization(id);

        const call = yield* apiClient(browser);
        const statuses = yield* Effect.all(
          [
            "/v1/org/settings",
            "/v1/mail/mailboxes",
            "/v1/mail/settings/ai",
            "/v1/org/settings",
          ].map((path) => Effect.map(call(path), (reply) => reply.status)),
          { concurrency: "unbounded" }
        );
        const memberships = yield* organizationsOf(id);

        expect(statuses).toEqual([200, 200, 200, 200]);
        expect(memberships.map(({ role }) => role)).toEqual(["owner"]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a Slack-only sign-in with a stale pending request provisions one workspace",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const email = "guest@slack-partner.test";
        const browser = yield* signedUp(email);
        const id = yield* userId(email);
        yield* signInOnlyWithSlack(id);
        const now = yield* Clock.currentTimeMillis;
        yield* Effect.promise(() =>
          db.insert(accessRequest).values({
            id: "request_stale",
            userId: id,
            email,
            createdAt: new Date(now),
          })
        );

        const call = yield* apiClient(browser);
        const replies = yield* Effect.all(
          ["/v1/org/settings", "/v1/mail/mailboxes", "/v1/org/settings"].map(
            (path) => call(path)
          ),
          { concurrency: "unbounded" }
        );

        const memberships = yield* organizationsOf(id);
        expect(replies.map(({ status }) => status)).toEqual([200, 200, 200]);
        expect(memberships.map(({ role }) => role)).toEqual(["owner"]);
        expect(yield* activeOrganizations(id)).toEqual([
          memberships[0]?.organizationId ?? "missing",
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a Slack-only user with a verified work email joins that domain's workspace",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const owner = yield* seedOrganization("slack-domain");
        yield* Effect.promise(() =>
          db
            .update(organization)
            .set({ autoJoinDomain: "slack-domain.test" })
            .where(eq(organization.id, owner.organizationId))
        );
        const browser = yield* signedUp("ana@slack-domain.test");
        const id = yield* userId("ana@slack-domain.test");
        yield* signInOnlyWithSlack(id);
        yield* Effect.promise(() =>
          db.update(user).set({ emailVerified: true }).where(eq(user.id, id))
        );

        const call = yield* apiClient(browser);
        const joined = yield* call("/v1/org/settings");

        expect(joined.status).toBe(200);
        expect(joined.body.role).toBe("member");
        expect(yield* organizationsOf(id)).toEqual([
          { organizationId: owner.organizationId, role: "member" },
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-18 a session lasts 30 days and is refreshed once it is a day old",
    () =>
      Effect.gen(function* () {
        const browser = yield* signedUp("lasting@auth.test");
        const id = yield* userId("lasting@auth.test");
        const call = yield* apiClient(browser);
        const now = yield* Clock.currentTimeMillis;
        const fresh = yield* sessionExpiry(id);

        expect(fresh - now).toBeGreaterThan(29 * DAY_MS);
        expect(fresh - now).toBeLessThanOrEqual(30 * DAY_MS + MINUTE_MS);

        yield* expireSessionAt(id, now + 28 * DAY_MS);
        yield* readUncached(browser);
        expect((yield* call("/v1/org/settings")).status).toBe(200);
        expect((yield* sessionExpiry(id)) - now).toBeGreaterThan(29 * DAY_MS);

        yield* expireSessionAt(id, now - MINUTE_MS);
        yield* readUncached(browser);
        expect((yield* call("/v1/org/settings")).status).toBe(401);
      }).pipe(Effect.scoped)
  );

  it.effect("no resolved membership is a recoverable NoOrganization", () =>
    Effect.gen(function* () {
      const browser = yield* signedUp("recover@auth.test");
      const membership = yield* Membership;
      const unavailable = yield* apiClient(browser).pipe(
        Effect.provideService(Membership, {
          ...membership,
          resolve: () => Effect.succeedNone,
        })
      );

      expect(yield* unavailable("/v1/access")).toEqual({
        status: 403,
        body: {
          _tag: "NoOrganization",
          message: "This account has no workspace",
        },
      });

      const call = yield* apiClient(browser);
      expect((yield* call("/v1/access")).status).toBe(204);
    }).pipe(Effect.scoped)
  );

  it.effect("only a missing session is unauthorized", () =>
    Effect.gen(function* () {
      const call = yield* apiClient({ jar: { header: () => "" } });
      expect(yield* call("/v1/org/settings")).toEqual({
        status: 401,
        body: undefined,
      });
    }).pipe(Effect.scoped)
  );
});
