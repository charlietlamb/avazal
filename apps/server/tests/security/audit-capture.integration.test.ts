import { expect } from "bun:test";
import { withAuditActor } from "@avazal/db/audit-actor";
import { auditEvents, member, organization } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq, sql } from "drizzle-orm";
import { Effect } from "effect";
import { seedAuditWorkspace } from "./audit-fixture";

it.live(TestDatabase)("atomic workspace audit capture", (it) => {
  it.effect(
    "records role changes with actor and target, without leaking actor to the next transaction",
    () =>
      Effect.gen(function* () {
        const { db, memberId, userId } =
          yield* seedAuditWorkspace("role_capture");
        yield* Effect.promise(async () => {
          await withAuditActor(
            db,
            { _tag: "Member", userId: "acting_admin" },
            async (tx) => {
              await tx
                .update(member)
                .set({ role: "admin" })
                .where(eq(member.id, memberId));
            }
          );
          await db
            .update(member)
            .set({ role: "member" })
            .where(eq(member.id, memberId));
          const rows = await db
            .select()
            .from(auditEvents)
            .where(eq(auditEvents.kind, "RoleChanged"));
          expect(
            rows
              .sort((left, right) =>
                left.actor._tag.localeCompare(right.actor._tag)
              )
              .map(({ actor, event }) => ({ actor, event }))
          ).toEqual([
            {
              actor: { _tag: "Member", userId: "acting_admin" },
              event: {
                _tag: "RoleChanged",
                resourceId: memberId,
                userId,
                role: "admin",
                previousRole: "owner",
              },
            },
            {
              actor: { _tag: "System", source: "database" },
              event: {
                _tag: "RoleChanged",
                resourceId: memberId,
                userId,
                role: "member",
                previousRole: "admin",
              },
            },
          ]);
          expect(JSON.stringify(rows)).not.toContain("content-canary");
        });
      })
  );

  it.effect("rolls the security mutation back if the audit insert fails", () =>
    Effect.gen(function* () {
      const { db, memberId } = yield* seedAuditWorkspace("write_failure");
      yield* Effect.promise(async () => {
        await expect(
          db.transaction(async (tx) => {
            await tx.execute(
              sql`alter table audit_events add constraint test_audit_failure check (organization_id <> 'write_failure') not valid`
            );
            await tx
              .update(member)
              .set({ role: "admin" })
              .where(eq(member.id, memberId));
          })
        ).rejects.toThrow();
        const [stored] = await db
          .select()
          .from(member)
          .where(eq(member.id, memberId));
        expect(stored?.role).toBe("owner");
        expect(
          await db
            .select()
            .from(auditEvents)
            .where(eq(auditEvents.organizationId, "write_failure"))
        ).toHaveLength(1);
        await expect(
          withAuditActor(
            db,
            { _tag: "Member", userId: "admin" },
            async (tx) => {
              await tx
                .update(member)
                .set({ role: "admin" })
                .where(eq(member.id, memberId));
              throw new Error("rollback-canary");
            }
          )
        ).rejects.toThrow("rollback-canary");
        expect(
          await db
            .select()
            .from(auditEvents)
            .where(eq(auditEvents.organizationId, "write_failure"))
        ).toHaveLength(1);
      });
    })
  );

  it.effect(
    "rejects updates, recent deletion and truncation, permits expired retention deletion, and survives org deletion",
    () =>
      Effect.gen(function* () {
        const { db, organizationId, now } =
          yield* seedAuditWorkspace("retention");
        yield* Effect.promise(async () => {
          await expect(
            db
              .update(auditEvents)
              .set({ kind: "tampered" })
              .where(eq(auditEvents.organizationId, organizationId))
              .execute()
          ).rejects.toThrow();
          await expect(
            db
              .delete(auditEvents)
              .where(eq(auditEvents.organizationId, organizationId))
              .execute()
          ).rejects.toThrow();
          await expect(
            db.execute(sql`truncate audit_events`).execute()
          ).rejects.toThrow();
          await db.insert(auditEvents).values({
            id: "old_event",
            organizationId,
            at: new Date(now.getTime() - 401 * 86_400_000),
            actor: { _tag: "System", source: "database" },
            kind: "OrganizationDeleted",
            event: { _tag: "OrganizationDeleted", resourceId: organizationId },
          });
          await expect(
            db
              .update(auditEvents)
              .set({ kind: "tampered" })
              .where(eq(auditEvents.id, "old_event"))
              .execute()
          ).rejects.toThrow();
          await db.delete(auditEvents).where(eq(auditEvents.id, "old_event"));
          await db
            .delete(organization)
            .where(eq(organization.id, organizationId));
          const rows = await db
            .select()
            .from(auditEvents)
            .where(eq(auditEvents.organizationId, organizationId));
          expect(rows.map(({ kind }) => kind).sort()).toEqual(
            ["MemberJoined", "MemberRemoved", "OrganizationDeleted"].sort()
          );
        });
      })
  );
});
