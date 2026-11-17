import { expect } from "bun:test";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { chatScope, mailScope, orgScope } from "@avazal/crypto/scopes/scope";
import { Database } from "@avazal/db/client";
import {
  dataKey,
  invitation,
  member,
  organization,
  session,
} from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq, sql } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { purgeableScopes } from "../../src/keys/repositories/purge-candidates";
import { SealedTablesRegistry } from "../../src/keys/repositories/sealed-registry";
import { OrganizationRemoval } from "../../src/organizations/organization-removal";
import { ApiHarness, apiClient } from "../api-client";
import { seedPurgeData } from "../keys/purge-fixtures";
import { cancelledWorkspaces } from "../test-billing";
import { signUpAsOwner } from "../worker/worker-harness";

it.live(ApiHarness, 120_000)("organization removal", (it) => {
  it.effect("requires an owner, fresh session and exact confirmation", () =>
    Effect.gen(function* () {
      const signed = yield* signUpAsOwner("removalrules");
      const call = yield* apiClient(signed.session);
      const db = yield* Database;
      const now = yield* Clock.currentTimeMillis;
      const remove = (confirmation: string) =>
        call("/v1/organization", {
          method: "DELETE",
          body: JSON.stringify({ confirmation }),
        });
      const [home] = yield* Effect.promise(() =>
        db
          .select()
          .from(organization)
          .where(eq(organization.id, signed.owner.organizationId))
      );
      yield* Effect.promise(() =>
        db
          .update(member)
          .set({ role: "member" })
          .where(eq(member.organizationId, signed.owner.organizationId))
      );
      expect((yield* remove(home?.name ?? "")).status).toBe(403);
      yield* Effect.promise(() =>
        db
          .update(member)
          .set({ role: "owner" })
          .where(eq(member.organizationId, signed.owner.organizationId))
      );
      yield* Effect.promise(() =>
        db
          .update(session)
          .set({ createdAt: new Date(now - 86_400_001) })
          .where(eq(session.userId, signed.owner.userId))
      );
      const stale = yield* remove(home?.name ?? "");
      expect(stale.status).toBe(403);
      expect(stale.body._tag).toBe("ReauthenticationRequired");
      yield* Effect.promise(() =>
        db
          .update(session)
          .set({ createdAt: new Date(now) })
          .where(eq(session.userId, signed.owner.userId))
      );
      const wrong = yield* remove(`${home?.name} `);
      expect(wrong.status).toBe(400);
      expect(wrong.body._tag).toBe("OrganizationConfirmationMismatch");
      const before = yield* cancelledWorkspaces;
      expect(before).not.toContain(signed.owner.organizationId);
      expect((yield* remove(home?.name ?? "")).status).toBe(204);
      expect(yield* cancelledWorkspaces).toContain(signed.owner.organizationId);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "destroys every scope before cascading organization deletion and leaves other organizations intact",
    () =>
      Effect.gen(function* () {
        const target = yield* seedPurgeData("removeall");
        const other = yield* seedPurgeData("keepall");
        const keys = yield* Keyring;
        const db = yield* Database;
        const removal = yield* OrganizationRemoval;
        const scopes = [
          orgScope(target.organizationId),
          mailScope(target.mailId),
          chatScope(target.workspaceId),
        ];
        yield* Effect.forEach(
          [...scopes, orgScope(other.organizationId)],
          keys.create
        );
        const now = new Date(yield* Clock.currentTimeMillis);
        yield* Effect.promise(async () => {
          await db.insert(invitation).values({
            id: "removeinvite",
            organizationId: target.organizationId,
            email: "invited@example.test",
            status: "pending",
            inviterId: target.userId,
            expiresAt: now,
            createdAt: now,
          });
          await db.insert(session).values({
            id: "removesession",
            token: "removetoken",
            userId: other.userId,
            activeOrganizationId: target.organizationId,
            createdAt: now,
            updatedAt: now,
            expiresAt: now,
          });
        });
        yield* removal.remove(target.organizationId);
        expect(yield* cancelledWorkspaces).toContain(target.organizationId);
        yield* Effect.promise(async () => {
          for (const spec of SealedTablesRegistry.tables) {
            const remaining = await db.execute(
              sql`select count(*)::int as count from ${spec.table} where organization_id = ${target.organizationId}`
            );
            expect(remaining.rows[0]?.count).toBe(0);
          }
          const candidates = await purgeableScopes(
            db,
            new Date(now.getTime() + 86_400_000)
          );
          expect(candidates.map((row) => row.scope)).toEqual(
            expect.arrayContaining(scopes)
          );
          expect(
            await db
              .select()
              .from(organization)
              .where(eq(organization.id, target.organizationId))
          ).toHaveLength(0);
          expect(
            await db
              .select()
              .from(member)
              .where(eq(member.organizationId, target.organizationId))
          ).toHaveLength(0);
          expect(
            await db
              .select()
              .from(invitation)
              .where(eq(invitation.organizationId, target.organizationId))
          ).toHaveLength(0);
          expect(
            await db
              .select()
              .from(organization)
              .where(eq(organization.id, other.organizationId))
          ).toHaveLength(1);
          expect(
            (
              await db
                .select()
                .from(session)
                .where(eq(session.id, "removesession"))
            )[0]?.activeOrganizationId
          ).toBeNull();
          const rows = await db.select().from(dataKey);
          for (const scope of scopes) {
            const key = rows.find((row) => row.scope === scope);
            expect(key?.destroyedAt).toBeInstanceOf(Date);
            expect(key?.wrappedKey).toBeNull();
            expect(key?.purgedAt).toBeNull();
          }
          expect(
            rows.find((row) => row.scope === orgScope(other.organizationId))
              ?.destroyedAt
          ).toBeNull();
        });
      })
  );
});
