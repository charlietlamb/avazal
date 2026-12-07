import { expect } from "bun:test";
import { Auth } from "@avazal/auth";
import { Database } from "@avazal/db/client";
import {
  apikey,
  chatAccount,
  invitation,
  mailAccount,
  member,
  memberDeparture,
  organization,
  user,
} from "@avazal/db/schema";
import { seedMailAccount } from "@avazal/db/testing/fixtures";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { type Session, signUp } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { and, eq, inArray } from "drizzle-orm";
import { Effect, Option } from "effect";
import { ApiHarness } from "../api-client";
import { linkSlack } from "../chat/chat-write-harness";
import {
  authSession,
  openWorkspace,
  signUpAndOpen,
} from "../worker/worker-harness";

const userIdOf = (email: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, email))
        .then(([row]) => row?.id ?? "")
    )
  );

const owned = (email: string) =>
  Effect.gen(function* () {
    const session = yield* authSession;
    const opened = yield* signUpAndOpen(session, email);
    const organizationId = Option.match(opened, {
      onNone: () => "",
      onSome: (found): string => found.organizationId,
    });
    return { session, organizationId };
  });

const joined = (
  organizationId: string,
  email: string,
  role: "admin" | "member"
) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const session = yield* authSession;
    yield* signUp(session, email);
    const userId = yield* userIdOf(email);
    const added = yield* Effect.promise(() =>
      auth.api.addMember({ body: { userId, organizationId, role } })
    );
    yield* post(session, "/api/auth/organization/set-active", {
      organizationId,
    });
    return { session, userId, memberId: added?.id ?? "" };
  });

const post = (session: Session, path: string, body: unknown) =>
  Effect.promise(async () => {
    const response = await session.post(path, body);
    const text = await response.text();
    return {
      status: response.status,
      body: text === "" ? undefined : JSON.parse(text),
    };
  });

const departures = (organizationId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ userId: memberDeparture.userId })
        .from(memberDeparture)
        .where(eq(memberDeparture.organizationId, organizationId))
    )
  );

const chatAccountsOf = (userId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: chatAccount.id })
        .from(chatAccount)
        .where(eq(chatAccount.userId, userId))
        .then((rows) => rows.length)
    )
  );

const membershipsOf = (userId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ organizationId: member.organizationId })
        .from(member)
        .where(eq(member.userId, userId))
    )
  );

const seedKey = (userId: string, organizationId: string, id: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.insert(apikey).values({
        id,
        key: `hash_${id}`,
        referenceId: userId,
        metadata: JSON.stringify({ organizationId }),
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    )
  );

const keysOf = (userId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: apikey.id })
        .from(apikey)
        .where(eq(apikey.referenceId, userId))
        .then((rows) => rows.map((row) => row.id))
    )
  );

const verifyEmail = (session: Session, email: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      await db
        .update(user)
        .set({ emailVerified: true })
        .where(eq(user.email, email));
      await session.get("/api/auth/get-session?disableCookieCache=true");
    })
  );

it.live(ApiHarness, 60_000)("membership", (it) => {
  it.effect("admins invite and members can't", () =>
    Effect.gen(function* () {
      const { organizationId } = yield* owned("boss@invites.test");
      const admin = yield* joined(organizationId, "ada@invites.test", "admin");
      const plain = yield* joined(organizationId, "mo@invites.test", "member");

      const byAdmin = yield* post(
        admin.session,
        "/api/auth/organization/invite-member",
        { email: "new@elsewhere.test", role: "member", organizationId }
      );
      const byMember = yield* post(
        plain.session,
        "/api/auth/organization/invite-member",
        { email: "other@elsewhere.test", role: "member", organizationId }
      );

      expect({ admin: byAdmin.status, member: byMember.status }).toEqual({
        admin: 200,
        member: 403,
      });
    }).pipe(Effect.scoped)
  );

  it.effect("nobody changes or removes their own membership", () =>
    Effect.gen(function* () {
      const { organizationId } = yield* owned("boss@self.test");
      const admin = yield* joined(organizationId, "ada@self.test", "admin");
      const plain = yield* joined(organizationId, "mo@self.test", "member");

      const demoteSelf = yield* post(
        admin.session,
        "/api/auth/organization/update-member-role",
        { memberId: admin.memberId, role: "member", organizationId }
      );
      const remove = yield* post(
        admin.session,
        "/api/auth/organization/remove-member",
        { memberIdOrEmail: admin.memberId, organizationId }
      );
      const demoteOther = yield* post(
        admin.session,
        "/api/auth/organization/update-member-role",
        { memberId: plain.memberId, role: "admin", organizationId }
      );

      expect({
        demoteSelf: [demoteSelf.status, demoteSelf.body?.code],
        remove: [remove.status, remove.body?.code],
        other: demoteOther.status,
      }).toEqual({
        demoteSelf: [403, "SELF_MEMBERSHIP_EDIT"],
        remove: [403, "SELF_MEMBERSHIP_EDIT"],
        other: 200,
      });
    }).pipe(Effect.scoped)
  );

  it.effect(
    "leaving records the departure and disconnects their mailboxes and Slack",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { organizationId } = yield* owned("boss@leave.test");
        const leaver = yield* joined(
          organizationId,
          "lee@leave.test",
          "member"
        );
        const slack = yield* SlackFake;
        yield* slack.addUser({
          id: "U0LEAVER",
          name: "lee",
          realName: "Lee",
          email: "lee@leave.test",
        });
        yield* slack.consentAs("U0LEAVER");
        yield* linkSlack(leaver.session);
        const chatAccountsBefore = yield* chatAccountsOf(leaver.userId);
        const mailboxId = toMailAccountId("macc_leaver");
        yield* seedMailAccount({
          id: mailboxId,
          organizationId,
          userId: leaver.userId,
          email: "lee@leave.test",
        });

        const left = yield* post(
          leaver.session,
          "/api/auth/organization/leave",
          {
            organizationId,
          }
        );
        const [mailbox] = yield* Effect.promise(() =>
          db
            .select({ status: mailAccount.status })
            .from(mailAccount)
            .where(eq(mailAccount.id, mailboxId))
        );
        const chatAccountsAfter = yield* chatAccountsOf(leaver.userId);

        expect({
          left: left.status,
          departures: yield* departures(organizationId),
          mailbox: mailbox?.status,
          chatAccounts: [chatAccountsBefore, chatAccountsAfter],
        }).toEqual({
          left: 200,
          departures: [{ userId: leaver.userId }],
          mailbox: "Disconnected",
          chatAccounts: [1, 0],
        });
      }).pipe(Effect.scoped)
  );

  it.effect("a removed member never auto-rejoins by email domain", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const boss = yield* owned("boss@rejoin.test");
      yield* Effect.promise(() =>
        db
          .update(organization)
          .set({ autoJoinDomain: "rejoin.test" })
          .where(eq(organization.id, boss.organizationId))
      );
      const removed = yield* joined(
        boss.organizationId,
        "gone@rejoin.test",
        "member"
      );
      yield* verifyEmail(removed.session, "gone@rejoin.test");

      const removal = yield* post(
        boss.session,
        "/api/auth/organization/remove-member",
        {
          memberIdOrEmail: removed.memberId,
          organizationId: boss.organizationId,
        }
      );
      const reopened = yield* openWorkspace("gone@rejoin.test");

      expect(removal.status).toBe(200);
      expect(yield* departures(boss.organizationId)).toEqual([
        { userId: removed.userId },
      ]);
      expect(Option.isSome(reopened)).toBe(true);
      expect(
        (yield* membershipsOf(removed.userId)).map(
          (row) => row.organizationId === boss.organizationId
        )
      ).toEqual([false]);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "an invite brings a departed member back and clears the record",
    () =>
      Effect.gen(function* () {
        const boss = yield* owned("boss@back.test");
        const returning = yield* joined(
          boss.organizationId,
          "ret@back.test",
          "member"
        );
        yield* verifyEmail(returning.session, "ret@back.test");
        yield* seedKey(returning.userId, boss.organizationId, "key_here");
        yield* seedKey(returning.userId, "org_elsewhere", "key_elsewhere");
        yield* post(boss.session, "/api/auth/organization/remove-member", {
          memberIdOrEmail: returning.memberId,
          organizationId: boss.organizationId,
        });
        const invited = yield* post(
          boss.session,
          "/api/auth/organization/invite-member",
          {
            email: "ret@back.test",
            role: "member",
            organizationId: boss.organizationId,
          }
        );

        const accepted = yield* post(
          returning.session,
          "/api/auth/organization/accept-invitation",
          { invitationId: invited.body?.id }
        );

        expect({
          accepted: accepted.status,
          departures: yield* departures(boss.organizationId),
          keys: yield* keysOf(returning.userId),
        }).toEqual({ accepted: 200, departures: [], keys: ["key_elsewhere"] });
      }).pipe(Effect.scoped)
  );

  it.effect("accepting an invite when already a member is a 409", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const auth = yield* Auth;
      const boss = yield* owned("boss@twice.test");
      const guest = yield* authSession;
      yield* signUp(guest, "twice@twice.test");
      yield* verifyEmail(guest, "twice@twice.test");
      const invited = yield* post(
        boss.session,
        "/api/auth/organization/invite-member",
        {
          email: "twice@twice.test",
          role: "member",
          organizationId: boss.organizationId,
        }
      );
      const userId = yield* userIdOf("twice@twice.test");
      yield* Effect.promise(() =>
        auth.api.addMember({
          body: { userId, organizationId: boss.organizationId, role: "member" },
        })
      );

      const accepted = yield* post(
        guest,
        "/api/auth/organization/accept-invitation",
        { invitationId: invited.body?.id }
      );
      const [stored] = yield* Effect.promise(() =>
        db
          .select({ status: invitation.status })
          .from(invitation)
          .where(
            and(
              eq(invitation.id, invited.body?.id ?? ""),
              eq(invitation.organizationId, boss.organizationId)
            )
          )
      );

      expect({
        accepted: [accepted.status, accepted.body?.code],
        invitation: stored?.status,
      }).toEqual({
        accepted: [409, "ALREADY_A_MEMBER"],
        invitation: "accepted",
      });
    }).pipe(Effect.scoped)
  );

  it.effect("first sign-ins beyond the pool size each get one workspace", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const emails = Array.from(
        { length: 12 },
        (_, index) => `rush${index}@rush${index}.test`
      );
      yield* Effect.forEach(emails, (email) =>
        Effect.flatMap(authSession, (session) => signUp(session, email))
      );
      const opened = yield* Effect.forEach(emails, openWorkspace, {
        concurrency: "unbounded",
      });
      const rows = yield* Effect.promise(() =>
        db
          .select({ email: user.email, organizationId: member.organizationId })
          .from(member)
          .innerJoin(user, eq(user.id, member.userId))
          .where(inArray(user.email, emails))
      );
      expect(opened.every(Option.isSome)).toBe(true);
      expect(rows).toHaveLength(emails.length);
      expect(new Set(rows.map((row) => row.organizationId)).size).toBe(
        emails.length
      );
    })
  );
});
