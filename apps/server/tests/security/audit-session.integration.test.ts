import { expect } from "bun:test";
import { auditEvents, session } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { seedAuditWorkspace } from "./audit-fixture";

it.live(TestDatabase)("session audit scope", (it) => {
  it.effect(
    "records first activation and both sides of workspace switches without crossing tenant ids",
    () =>
      Effect.gen(function* () {
        const { db, now, userId, organizationId } =
          yield* seedAuditWorkspace("session_first");
        const other = yield* seedAuditWorkspace("session_other");
        yield* Effect.promise(async () => {
          await db.insert(session).values({
            id: "initial_session",
            token: "secret-canary-session",
            userId,
            createdAt: now,
            updatedAt: now,
            expiresAt: now,
          });
          await db
            .update(session)
            .set({ activeOrganizationId: organizationId })
            .where(eq(session.id, "initial_session"));
          await db
            .update(session)
            .set({ activeOrganizationId: organizationId, updatedAt: now })
            .where(eq(session.id, "initial_session"));
          await db
            .update(session)
            .set({ activeOrganizationId: other.organizationId })
            .where(eq(session.id, "initial_session"));
          await db
            .update(session)
            .set({ activeOrganizationId: null })
            .where(eq(session.id, "initial_session"));
          await db.delete(session).where(eq(session.id, "initial_session"));
          for (const current of [organizationId, other.organizationId]) {
            const rows = (
              await db
                .select()
                .from(auditEvents)
                .where(eq(auditEvents.organizationId, current))
            ).filter(({ event }) => event.resourceId === "initial_session");
            expect(rows.map(({ kind }) => kind).sort()).toEqual([
              "SessionActivated",
              "SessionDeactivated",
            ]);
            expect(JSON.stringify(rows)).not.toContain("secret-canary");
            expect(JSON.stringify(rows)).not.toContain(
              JSON.stringify(
                current === organizationId
                  ? other.organizationId
                  : organizationId
              )
            );
          }
        });
      })
  );
});
