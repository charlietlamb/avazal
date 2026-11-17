import { expect } from "bun:test";
import { AccountDeletion } from "@avazal/auth/deletion/account-deletion";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { orgScope } from "@avazal/crypto/scopes/scope";
import { Database } from "@avazal/db/client";
import {
  account,
  apikey,
  dataKey,
  documentRevision,
  fileNode,
  member,
  organization,
  session,
  user,
} from "@avazal/db/schema";
import { DocumentRevision } from "@avazal/schema/documents/documents";
import { it } from "@avazal/testing/effect-test";
import { seedOrganization } from "@avazal/testing/fixtures";
import { eq } from "drizzle-orm";
import { Effect, Schema, TestClock } from "effect";
import { AccountJobs, accountGroupOf } from "../../src/accounts/jobs";
import {
  AccountHarness,
  notifications,
  queued,
  revoked,
  START,
  seedAccount,
} from "./account-deletion-harness";

it.live(AccountHarness, 120_000)("account deletion lifecycle", (it) => {
  it.effect(
    "requests, cancels, reschedules and deletes after seven days including sole-member org and credentials",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(START.getTime());
        const actor = yield* seedAccount("accountlifecycle");
        const other = yield* seedOrganization("accountother");
        const db = yield* Database;
        const accounts = yield* AccountDeletion;
        const jobs = yield* AccountJobs;
        const keys = yield* Keyring;
        yield* keys.create(orgScope(actor.organizationId));
        yield* Effect.promise(async () => {
          await db.insert(member).values({
            id: "shared_member",
            userId: actor.userId,
            organizationId: other.organizationId,
            role: "member",
            createdAt: START,
          });
          await db.insert(account).values({
            id: "oauth_lifecycle",
            accountId: "oauth_lifecycle",
            providerId: "google",
            userId: actor.userId,
            accessToken: "test",
            createdAt: START,
            updatedAt: START,
          });
          await db.insert(apikey).values({
            id: "key_lifecycle",
            key: "test",
            referenceId: actor.userId,
            createdAt: START,
            updatedAt: START,
            metadata: JSON.stringify({
              sessionId: actor.sessionId,
              organizationId: actor.organizationId,
            }),
          });
          await db.transaction(async (tx) => {
            await tx.insert(fileNode).values({
              id: "doc_shared_history",
              organizationId: other.organizationId,
              name: new Uint8Array([1]),
              kind: "file",
              revisionId: "drev_shared_history",
              createdAt: START,
              updatedAt: START,
            });
            await tx.insert(documentRevision).values({
              id: "drev_shared_history",
              documentId: "doc_shared_history",
              organizationId: other.organizationId,
              actorId: actor.userId,
              origin: "native",
              bytes: 1,
              createdAt: START,
            });
          });
        });
        const scheduled = yield* accounts.request(
          actor,
          "ACCOUNTLIFECYCLE@EXAMPLE.COM"
        );
        expect(scheduled.scheduledAt).toBe("2026-01-08T00:00:00.000Z");
        expect(
          (yield* accounts.request(actor, "accountlifecycle@example.com"))
            .scheduledAt
        ).toBe(scheduled.scheduledAt);
        expect(
          notifications.filter(
            (notice) => notice.email === "accountlifecycle@example.com"
          )
        ).toHaveLength(1);
        expect(
          notifications.find(
            (notice) => notice.email === "accountlifecycle@example.com"
          )?.url
        ).toBe("https://avazal.test/settings/profile");
        expect((yield* accounts.cancel(actor.userId)).scheduledAt).toBeNull();
        yield* accounts.request(actor, "accountlifecycle@example.com");
        expect(yield* accounts.sweep).not.toContain(actor.userId);
        yield* TestClock.adjust("7 days");
        yield* jobs.handle({ _tag: "SweepAccountDeletions" });
        expect(
          queued.some(
            (envelope) => JSON.parse(envelope.body).userId === actor.userId
          )
        ).toBe(true);
        expect(
          accountGroupOf({ _tag: "DeleteAccount", userId: actor.userId })
        ).toBe(`accounts:${actor.userId}`);
        expect(
          (yield* jobs.handle({ _tag: "DeleteAccount", userId: actor.userId }))
            ._tag
        ).toBe("Done");
        for (const table of [user, session, account]) {
          const rows = yield* Effect.promise(() => db.select().from(table));
          expect(
            rows.some((row) =>
              "userId" in row
                ? row.userId === actor.userId
                : row.id === actor.userId
            )
          ).toBe(false);
        }
        expect(
          yield* Effect.promise(() =>
            db.select().from(apikey).where(eq(apikey.referenceId, actor.userId))
          )
        ).toHaveLength(0);
        expect(
          yield* Effect.promise(() =>
            db
              .select()
              .from(organization)
              .where(eq(organization.id, actor.organizationId))
          )
        ).toHaveLength(0);
        expect(
          yield* Effect.promise(() =>
            db
              .select()
              .from(organization)
              .where(eq(organization.id, other.organizationId))
          )
        ).toHaveLength(1);
        const [destroyed] = yield* Effect.promise(() =>
          db
            .select()
            .from(dataKey)
            .where(eq(dataKey.scope, orgScope(actor.organizationId)))
        );
        expect(destroyed?.destroyedAt).not.toBeNull();
        expect(destroyed?.wrappedKey).toBeNull();
        expect(revoked).toContain(actor.userId);
        const [revision] = yield* Effect.promise(() =>
          db
            .select()
            .from(documentRevision)
            .where(eq(documentRevision.id, "drev_shared_history"))
        );
        expect(revision?.actorId).toBeNull();
        expect(
          Schema.decodeUnknownSync(DocumentRevision)({
            ...revision,
            createdAt: revision?.createdAt.toISOString(),
          }).actorId
        ).toBeNull();
        expect(yield* accounts.run(actor.userId)).toBe(true);
      })
  );
});
