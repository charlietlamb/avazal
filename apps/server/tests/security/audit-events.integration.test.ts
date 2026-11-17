import { expect } from "bun:test";
import {
  apikey,
  auditEvents,
  invitation,
  mailAccount,
  mailOutbox,
  member,
  organization,
  session,
} from "@avazal/db/schema";
import { AuditEntry } from "@avazal/schema/audit/audit-event";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { seedAuditWorkspace } from "./audit-fixture";

it.live(TestDatabase)("security event projections", (it) => {
  it.effect(
    "captures credentials, invitations, connections, sends and auto-join without tokens or content",
    () =>
      Effect.gen(function* () {
        const { db, now, organizationId, userId, memberId } =
          yield* seedAuditWorkspace("events");
        yield* Effect.promise(async () => {
          await db.insert(session).values({
            id: "session",
            token: "secret-canary-session",
            userId,
            activeOrganizationId: organizationId,
            expiresAt: now,
            createdAt: now,
            updatedAt: now,
          });
          await db.delete(session).where(eq(session.id, "session"));
          await db.insert(apikey).values({
            id: "key",
            key: "secret-canary-key",
            referenceId: userId,
            metadata: JSON.stringify({
              organizationId,
              ignored: "secret-canary-metadata",
            }),
            permissions: "secret-canary-permissions",
            createdAt: now,
            updatedAt: now,
          });
          await db
            .update(apikey)
            .set({ requestCount: 1, lastRequest: now })
            .where(eq(apikey.id, "key"));
          await db
            .update(apikey)
            .set({ enabled: false })
            .where(eq(apikey.id, "key"));
          await db.delete(apikey).where(eq(apikey.id, "key"));
          await db.insert(invitation).values({
            id: "invite",
            organizationId,
            inviterId: userId,
            email: "secret-canary@example.test",
            role: "member",
            status: "pending",
            expiresAt: now,
            createdAt: now,
          });
          await db
            .update(invitation)
            .set({ status: "canceled" })
            .where(eq(invitation.id, "invite"));
          await db.delete(invitation).where(eq(invitation.id, "invite"));
          await db.insert(mailAccount).values({
            id: "mail",
            organizationId,
            userId,
            provider: "gmail",
            email: "secret-canary@example.test",
            status: "Live",
            createdAt: now,
            updatedAt: now,
          });
          await db
            .update(mailAccount)
            .set({ eventSeq: 2 })
            .where(eq(mailAccount.id, "mail"));
          await db
            .update(mailAccount)
            .set({ status: "Disconnected" })
            .where(eq(mailAccount.id, "mail"));
          await db.insert(mailOutbox).values({
            id: "outbox",
            organizationId,
            userId,
            accountId: "mail",
            source: "compose",
            sourceId: "draft",
            message: Buffer.from("secret-canary-message"),
            messageId: "secret-canary-rfc822-id",
            status: "scheduled",
            sendAt: now,
            createdAt: now,
            updatedAt: now,
          });
          await db
            .update(mailOutbox)
            .set({ status: "sent" })
            .where(eq(mailOutbox.id, "outbox"));
          await db
            .update(mailOutbox)
            .set({ updatedAt: now })
            .where(eq(mailOutbox.id, "outbox"));
          await db.delete(mailAccount).where(eq(mailAccount.id, "mail"));
          await db
            .update(organization)
            .set({ autoJoinDomain: "secret-canary.test" })
            .where(eq(organization.id, organizationId));
          await db.delete(member).where(eq(member.id, memberId));
          const rows = await db
            .select()
            .from(auditEvents)
            .where(eq(auditEvents.organizationId, organizationId));
          expect(rows.map(({ kind }) => kind).sort()).toEqual(
            [
              "MemberJoined",
              "SessionCreated",
              "SessionDeleted",
              "KeyCreated",
              "KeyChanged",
              "KeyRevoked",
              "InvitationCreated",
              "InvitationChanged",
              "InvitationDeleted",
              "ConnectionCreated",
              "ConnectionChanged",
              "MailSent",
              "ConnectionDeleted",
              "AutoJoinChanged",
              "MemberRemoved",
            ].sort()
          );
          expect(JSON.stringify(rows)).not.toContain("secret-canary");
          expect(JSON.stringify(rows)).not.toContain("content-canary");
          for (const row of rows) {
            expect(Schema.is(AuditEntry)(row)).toBe(true);
          }
        });
      })
  );
});
