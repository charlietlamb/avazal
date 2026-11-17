import { expect } from "bun:test";
import { AccountDeletion } from "@avazal/auth/deletion/account-deletion";
import { Database } from "@avazal/db/client";
import { member, session, user } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { seedMember } from "@avazal/testing/fixtures";
import { eq } from "drizzle-orm";
import { Effect, TestClock } from "effect";
import { AccountJobs } from "../../src/accounts/jobs";
import { AccountHarness, START, seedAccount } from "./account-deletion-harness";

it.live(AccountHarness, 120_000)("account deletion safeguards", (it) => {
  it.effect(
    "refuses stale sessions, missing sessions, incorrect email and sole ownership with peers",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(START.getTime());
        const actor = yield* seedAccount("accountrules");
        const db = yield* Database;
        const accounts = yield* AccountDeletion;
        expect(
          (yield* accounts
            .request(actor, "wrong@example.com")
            .pipe(Effect.flip))._tag
        ).toBe("AccountConfirmationMismatch");
        expect(
          (yield* accounts
            .request(
              { ...actor, sessionId: undefined },
              "accountrules@example.com"
            )
            .pipe(Effect.flip))._tag
        ).toBe("ReauthenticationRequired");
        yield* Effect.promise(() =>
          db
            .update(session)
            .set({ createdAt: new Date(START.getTime() - 86_400_001) })
            .where(eq(session.id, actor.sessionId))
        );
        expect(
          (yield* accounts
            .request(actor, "accountrules@example.com")
            .pipe(Effect.flip))._tag
        ).toBe("ReauthenticationRequired");
        yield* Effect.promise(() =>
          db
            .update(session)
            .set({ createdAt: START })
            .where(eq(session.id, actor.sessionId))
        );
        yield* seedMember(actor.organizationId, "accountpeer");
        expect(
          (yield* accounts
            .request(actor, "accountrules@example.com")
            .pipe(Effect.flip))._tag
        ).toBe("OwnershipTransferRequired");
        expect((yield* accounts.status(actor.userId)).scheduledAt).toBeNull();
      })
  );
  it.effect(
    "cancellation wins even for an already-enqueued deletion and missing users are harmless",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(START.getTime());
        const actor = yield* seedAccount("accountcancel");
        const accounts = yield* AccountDeletion;
        const db = yield* Database;
        yield* accounts.request(actor, "accountcancel@example.com");
        yield* TestClock.adjust("6 days");
        expect(yield* accounts.run(actor.userId)).toBe(true);
        yield* TestClock.adjust("1 day");
        expect(yield* accounts.sweep).toContain(actor.userId);
        yield* accounts.cancel(actor.userId);
        yield* TestClock.adjust("2 days");
        expect(yield* accounts.run(actor.userId)).toBe(true);
        expect(
          yield* Effect.promise(() =>
            db.select().from(user).where(eq(user.id, actor.userId))
          )
        ).toHaveLength(1);
        expect(yield* accounts.sweep).not.toContain(actor.userId);
        expect((yield* accounts.cancel("missing")).scheduledAt).toBeNull();
        expect(yield* accounts.run("missing")).toBe(true);
      })
  );
  it.effect(
    "defers if sole ownership arises during the grace period and tolerates email failure",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(START.getTime());
        const actor = yield* seedAccount("notificationfailure");
        const accounts = yield* AccountDeletion;
        const jobs = yield* AccountJobs;
        const db = yield* Database;
        yield* accounts.request(actor, "notificationfailure@example.com");
        yield* seedMember(actor.organizationId, "runtimepeer");
        yield* TestClock.adjust("7 days");
        expect(
          (yield* jobs.handle({ _tag: "DeleteAccount", userId: actor.userId }))
            ._tag
        ).toBe("Defer");
        expect(
          (yield* accounts.status(actor.userId)).scheduledAt
        ).not.toBeNull();
        yield* Effect.promise(() =>
          db
            .update(member)
            .set({ role: "owner" })
            .where(eq(member.userId, "user_runtimepeer"))
        );
        expect(yield* accounts.run(actor.userId)).toBe(true);
      })
  );
});
