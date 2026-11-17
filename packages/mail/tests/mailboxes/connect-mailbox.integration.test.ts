import { expect } from "bun:test";
import { AccountHooks, LinkRejected } from "@avazal/auth/account-hooks";
import { Membership, MembershipLive } from "@avazal/auth/membership/membership";
import { Database } from "@avazal/db/client";
import {
  account,
  mailAccount,
  member,
  organization,
  user,
} from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { UserId } from "@avazal/schema/principal";
import { grantState, scopesFor } from "@avazal/schema/providers/capability";
import { signUp } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Chunk, Effect, Option, PubSub, Queue } from "effect";
import { MailAccounts } from "../../src/repositories/accounts/mail-accounts";
import { MailTokens } from "../../src/services/mailboxes/mail-tokens";
import { MailboxReconnects } from "../../src/services/mailboxes/mailbox-reconnects";
import { AuthHarness, browser, linkGmail, WEB_URL } from "./auth-harness";

const openWorkspace = (email: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [found] = yield* Effect.promise(() =>
      db.select({ id: user.id }).from(user).where(eq(user.email, email))
    );
    const membership = yield* Membership;
    return yield* membership.resolve(
      UserId.make(found?.id ?? "missing"),
      Option.none()
    );
  }).pipe(Effect.provide(MembershipLive));

const setActive = (
  session: Effect.Effect.Success<typeof browser>,
  organizationId: string
) =>
  Effect.promise(() =>
    session.post("/api/auth/organization/set-active", { organizationId })
  );

const rows = Effect.flatMap(Database, (db) =>
  Effect.promise(async () => ({
    accounts: await db
      .select({
        id: account.id,
        accountId: account.accountId,
        accessToken: account.accessToken,
        refreshToken: account.refreshToken,
      })
      .from(account)
      .where(eq(account.providerId, "gmail")),
    mailboxes: await db
      .select({
        id: mailAccount.id,
        authAccountId: mailAccount.authAccountId,
        email: mailAccount.email,
        status: mailAccount.status,
        statusReason: mailAccount.statusReason,
      })
      .from(mailAccount),
  }))
);

it.live(AuthHarness)("Better Auth gmail connection", (it) => {
  it.effect("links, re-links, degrades on a revoked grant, and unlinks", () =>
    Effect.gen(function* () {
      const fake = yield* GmailFake;
      const mailboxes = yield* MailAccounts;
      const tokens = yield* MailTokens;
      const db = yield* Database;
      const session = yield* browser;
      yield* signUp(session, "owner@acme.test");

      const reconnects = yield* PubSub.subscribe(yield* MailboxReconnects);
      const first = yield* linkGmail(session);
      const linked = yield* rows;
      const mailboxId = toMailAccountId(linked.mailboxes[0]?.id);

      expect(Chunk.toReadonlyArray(yield* Queue.takeAll(reconnects))).toEqual([
        mailboxId,
      ]);

      expect(first.authorize.searchParams.get("scope")).toBe(
        "openid email profile https://www.googleapis.com/auth/gmail.modify"
      );
      expect(first.authorize.searchParams.get("access_type")).toBe("offline");
      expect(first.authorize.searchParams.get("prompt")).toBe("consent");
      expect(first.authorize.searchParams.get("code_challenge_method")).toBe(
        "S256"
      );
      expect(first.callback.status).toBe(302);
      expect(first.callback.headers.get("location")).toBe(`${WEB_URL}/inbox`);
      expect(linked.accounts.map((row) => row.accountId)).toEqual([
        fake.subject,
      ]);
      expect(linked.accounts[0]?.accessToken?.includes("fake-access")).toBe(
        false
      );
      expect(linked.accounts[0]?.refreshToken?.includes("fake-refresh")).toBe(
        false
      );
      expect(
        linked.mailboxes.map(({ authAccountId, email, status }) => ({
          authAccountId,
          email,
          status,
        }))
      ).toEqual([
        {
          authAccountId: linked.accounts[0]?.id ?? "",
          email: "owner@example.com",
          status: "Connecting",
        },
      ]);

      yield* linkGmail(session);
      const relinked = yield* rows;

      expect(relinked.accounts.length).toBe(1);
      expect(relinked.mailboxes.map((row) => row.id)).toEqual([mailboxId]);
      expect(Chunk.toReadonlyArray(yield* Queue.takeAll(reconnects))).toEqual([
        mailboxId,
      ]);

      for (const signal of ["BackfillStarted", "BackfillCompleted"] as const) {
        yield* mailboxes.applySignal(mailboxId, { _tag: signal }, new Date());
      }
      yield* Effect.promise(() =>
        db
          .update(account)
          .set({ accessTokenExpiresAt: new Date(0) })
          .where(eq(account.providerId, "gmail"))
      );
      yield* fake.revokeToken();
      const failure = yield* Effect.flip(tokens.accessToken(mailboxId));
      const degraded = yield* rows;

      expect(failure._tag).toBe("Transient");
      expect(
        degraded.mailboxes.map(({ status, statusReason }) => [
          status,
          statusReason,
        ])
      ).toEqual([["Degraded", "token refresh failed"]]);

      const unlinked = yield* Effect.promise(() =>
        session.post("/api/auth/unlink-account", {
          providerId: "gmail",
          accountId: fake.subject,
        })
      );
      const after = yield* rows;

      expect(unlinked.status).toBe(200);
      expect(after.accounts).toEqual([]);
      expect(
        after.mailboxes.map(({ authAccountId, status }) => ({
          authAccountId,
          status,
        }))
      ).toEqual([{ authAccountId: null, status: "Disconnected" }]);
    }).pipe(Effect.scoped)
  );
});

it.live(AuthHarness)("calendar permission on a connected mailbox", (it) => {
  it.effect("records the calendar grant on the existing mailbox", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const session = yield* browser;
      yield* signUp(session, "calendar@acme.test");
      yield* linkGmail(session);
      const [before] = (yield* rows).mailboxes;

      const calendar = yield* linkGmail(
        session,
        scopesFor(["mail", "calendar"])
      );
      const after = yield* Effect.promise(() =>
        db
          .select({ id: mailAccount.id, scope: mailAccount.scope })
          .from(mailAccount)
      );

      expect(calendar.authorize.searchParams.get("scope")).toBe(
        "openid email profile https://www.googleapis.com/auth/gmail.modify https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events.freebusy"
      );
      expect(
        calendar.authorize.searchParams.get("include_granted_scopes")
      ).toBe("true");
      expect(after.map(({ id }) => id)).toEqual([before?.id ?? "missing"]);
      expect(after[0]?.scope).toBe(
        "openid,email,profile,https://www.googleapis.com/auth/gmail.modify,https://www.googleapis.com/auth/calendar.events,https://www.googleapis.com/auth/calendar.calendarlist.readonly,https://www.googleapis.com/auth/calendar.events.freebusy"
      );
      expect(grantState(after[0]?.scope ?? null, "calendar")).toBe("granted");
      expect(grantState(after[0]?.scope ?? null, "mail")).toBe("granted");
    }).pipe(Effect.scoped)
  );
});

const CALENDAR_EVENTS = "https://www.googleapis.com/auth/calendar.events";
const CALENDAR_LIST =
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly";
const CALENDAR_FREEBUSY =
  "https://www.googleapis.com/auth/calendar.events.freebusy";
const CONNECT_GMAIL_SCOPES = scopesFor(["mail", "calendar"]);

const storedGrants = Effect.flatMap(Database, (db) =>
  Effect.promise(() =>
    db
      .select({
        id: mailAccount.id,
        scope: mailAccount.scope,
        status: mailAccount.status,
      })
      .from(mailAccount)
  )
);

it.live(AuthHarness)("consent on Connect Gmail", (it) => {
  it.effect("asks for identity, Gmail and Calendar and nothing else", () =>
    Effect.gen(function* () {
      const session = yield* browser;
      yield* signUp(session, "exact@acme.test");

      const { authorize } = yield* linkGmail(session, CONNECT_GMAIL_SCOPES);

      expect(
        (authorize.searchParams.get("scope") ?? "").split(" ").toSorted()
      ).toEqual(
        [
          "openid",
          "email",
          "profile",
          "https://www.googleapis.com/auth/gmail.modify",
          CALENDAR_EVENTS,
          CALENDAR_LIST,
          CALENDAR_FREEBUSY,
        ].toSorted()
      );
    }).pipe(Effect.scoped)
  );
});

it.live(AuthHarness)("unticking Calendar on consent", (it) => {
  it.effect("connects mail, and Calendar can follow", () =>
    Effect.gen(function* () {
      const fake = yield* GmailFake;
      const session = yield* browser;
      yield* signUp(session, "unticked@acme.test");
      yield* fake.denyScopes([
        CALENDAR_EVENTS,
        CALENDAR_LIST,
        CALENDAR_FREEBUSY,
      ]);

      yield* linkGmail(session, CONNECT_GMAIL_SCOPES);
      const [unticked] = yield* storedGrants;

      expect(unticked?.status).not.toBe("Disconnected");
      expect(grantState(unticked?.scope ?? null, "mail")).toBe("granted");
      expect(grantState(unticked?.scope ?? null, "calendar")).toBe("missing");

      yield* linkGmail(session, scopesFor(["mail", "calendar"]));
      const after = yield* storedGrants;

      expect(after.map(({ id }) => id)).toEqual([unticked?.id ?? "missing"]);
      expect(grantState(after[0]?.scope ?? null, "mail")).toBe("granted");
      expect(grantState(after[0]?.scope ?? null, "calendar")).toBe("granted");
    }).pipe(Effect.scoped)
  );
});

it.live(AuthHarness)("unticking one Calendar scope on consent", (it) => {
  it.effect("leaves a partial grant beside working mail", () =>
    Effect.gen(function* () {
      const fake = yield* GmailFake;
      const session = yield* browser;
      yield* signUp(session, "half@acme.test");
      yield* fake.denyScopes([CALENDAR_FREEBUSY]);

      yield* linkGmail(session, CONNECT_GMAIL_SCOPES);
      const [half] = yield* storedGrants;

      expect(grantState(half?.scope ?? null, "mail")).toBe("granted");
      expect(grantState(half?.scope ?? null, "calendar")).toBe("partial");
    }).pipe(Effect.scoped)
  );
});

it.live(AuthHarness)("gmail connection with several workspaces", (it) => {
  it.effect("lands in the linking session's active workspace", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const linking = yield* browser;
      yield* signUp(linking, "multi@acme.test");
      yield* openWorkspace("multi@acme.test");
      const [owner] = yield* Effect.promise(() =>
        db
          .select({ id: user.id, organizationId: member.organizationId })
          .from(user)
          .innerJoin(member, eq(member.userId, user.id))
          .where(eq(user.email, "multi@acme.test"))
      );
      const userId = owner?.id ?? "";
      const home = owner?.organizationId ?? "";
      yield* Effect.promise(async () => {
        await db.insert(organization).values({
          id: "org_invited",
          name: "Invited",
          slug: "invited",
          createdAt: new Date(),
        });
        await db.insert(member).values({
          id: "member_invited",
          organizationId: "org_invited",
          userId,
          role: "member",
          createdAt: new Date(),
        });
      });
      yield* setActive(linking, "org_invited");
      const other = yield* browser;
      yield* Effect.promise(() =>
        other.post("/api/auth/sign-in/email", {
          email: "multi@acme.test",
          password: "correct-horse-battery",
        })
      );
      yield* setActive(other, home);

      yield* linkGmail(linking);
      const mailboxes = yield* Effect.promise(() =>
        db
          .select({ organizationId: mailAccount.organizationId })
          .from(mailAccount)
          .where(eq(mailAccount.userId, userId))
      );

      expect(mailboxes).toEqual([{ organizationId: "org_invited" }]);
    })
  );
});

it.live(AuthHarness)("gmail connection without a workspace", (it) => {
  it.effect("creates a workspace for the user before the mailbox", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const session = yield* browser;
      yield* signUp(session, "orphan@acme.test");
      const [owner] = yield* Effect.promise(() =>
        db
          .select({ id: user.id })
          .from(user)
          .where(eq(user.email, "orphan@acme.test"))
      );
      const userId = owner?.id ?? "";
      yield* Effect.promise(() =>
        db.delete(member).where(eq(member.userId, userId))
      );

      const { callback } = yield* linkGmail(session);
      const [workspace] = yield* Effect.promise(() =>
        db
          .select({ organizationId: member.organizationId })
          .from(member)
          .where(eq(member.userId, userId))
      );
      const mailboxes = yield* Effect.promise(() =>
        db
          .select({ organizationId: mailAccount.organizationId })
          .from(mailAccount)
          .where(eq(mailAccount.userId, userId))
      );

      expect(callback.headers.get("location")).toBe(`${WEB_URL}/inbox`);
      expect(mailboxes).toEqual([
        { organizationId: workspace?.organizationId ?? "missing" },
      ]);
    })
  );

  it.effect(
    "rejects the link with a typed code when no workspace resolves",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const hooks = yield* AccountHooks;
        const linked = {
          id: "acct_without_workspace",
          accountId: "sub-without-workspace",
          providerId: "gmail",
          userId: "user_without_workspace",
        };

        const rejection = yield* Effect.promise(() =>
          hooks
            .onLinked(linked, async () => undefined)
            .then(
              () => null,
              (error: unknown) => error
            )
        );
        const mailboxes = yield* Effect.promise(() =>
          db
            .select({ id: mailAccount.id })
            .from(mailAccount)
            .where(eq(mailAccount.authAccountId, linked.id))
        );

        expect(rejection).toEqual(
          new LinkRejected({ code: "no_organization" })
        );
        expect(mailboxes).toEqual([]);
      })
  );
});
