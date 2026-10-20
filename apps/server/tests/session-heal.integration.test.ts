import { expect } from "bun:test";
import { Auth } from "@avazal/auth";
import { Database } from "@avazal/db/client";
import { member, session as sessionTable, user } from "@avazal/db/schema";
import { browserSession, signUp } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "./api-client";

const API_ORIGIN = "http://127.0.0.1:3003";
const WEB_URL = "http://localhost:3005";

const signedUp = (email: string) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const session = browserSession(
      (request) => auth.handler(request),
      API_ORIGIN,
      WEB_URL
    );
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

const forgetOrganization = (id: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .update(sessionTable)
        .set({ activeOrganizationId: null })
        .where(eq(sessionTable.userId, id))
    )
  );

it.live(ApiHarness, 60_000)("session healing", (it) => {
  it.effect(
    "a session that predates its workspace is healed on the first API call",
    () =>
      Effect.gen(function* () {
        const browser = yield* signedUp("stale@heal.test");
        const id = yield* userId("stale@heal.test");
        const [home] = yield* organizationsOf(id);
        yield* forgetOrganization(id);
        expect(yield* activeOrganizations(id)).toEqual([null]);

        const call = yield* apiClient(browser);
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
            "/v1/mail/senders",
            "/v1/mail/settings/ai",
            "/v1/mail/labels",
            "/v1/org/settings",
          ].map((path) => Effect.map(call(path), (reply) => reply.status)),
          { concurrency: "unbounded" }
        );
        const memberships = yield* organizationsOf(id);

        expect(statuses).toEqual([200, 200, 200, 200, 200, 200]);
        expect(memberships.map(({ role }) => role)).toEqual(["owner"]);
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
