import { expect } from "bun:test";
import { auditEvents } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { Effect, Layer } from "effect";
import { AuditLog, AuditLogLive } from "../../src/audit/audit-log";
import { seedAuditWorkspace } from "./audit-fixture";

it.live(AuditLogLive.pipe(Layer.provideMerge(TestDatabase)))(
  "audit history reader",
  (it) => {
    it.effect(
      "paginates tied timestamps without duplicates and isolates tenants, actors and kinds",
      () =>
        Effect.gen(function* () {
          const { db, organizationId } = yield* seedAuditWorkspace("reader");
          const audit = yield* AuditLog;
          const at = new Date("2026-01-01T00:00:00.123Z");
          yield* Effect.promise(async () => {
            for (const id of [
              "00000000-0000-4000-8000-000000000001",
              "00000000-0000-4000-8000-000000000002",
              "00000000-0000-4000-8000-000000000003",
            ]) {
              await db.insert(auditEvents).values({
                id,
                at,
                organizationId,
                actor: { _tag: "Member", userId: "reader_admin" },
                kind: "KeyRevoked",
                event: { _tag: "KeyRevoked", resourceId: id, userId: "target" },
              });
            }
          });
          const first = yield* audit.list(organizationId, {
            limit: 2,
            kind: "KeyRevoked",
          });
          expect(first.items.map(({ id }) => id)).toEqual([
            "00000000-0000-4000-8000-000000000003",
            "00000000-0000-4000-8000-000000000002",
          ]);
          const second = yield* audit.list(organizationId, {
            limit: 2,
            kind: "KeyRevoked",
            cursor: first.nextCursor ?? "",
          });
          expect(second.items.map(({ id }) => id)).toEqual([
            "00000000-0000-4000-8000-000000000001",
          ]);
          expect(second.nextCursor).toBeNull();
          expect((yield* audit.list("other_tenant", {})).items).toEqual([]);
          expect(
            (yield* audit.list(organizationId, { actorUserId: "someone_else" }))
              .items
          ).toEqual([]);
          expect(
            (yield* audit.list(organizationId, {
              actorUserId: "reader_admin",
              since: at,
              until: at,
            })).items
          ).toHaveLength(3);
          expect(
            (yield* audit.list(organizationId, {
              since: new Date("2026-01-02"),
              kind: "KeyRevoked",
            })).items
          ).toEqual([]);
          const malformed = yield* audit
            .list(organizationId, { cursor: "garbage" })
            .pipe(Effect.flip);
          expect(malformed._tag).toBe("InvalidCursor");
          const crossTenant = yield* audit
            .list("other_tenant", { cursor: first.nextCursor ?? "" })
            .pipe(Effect.flip);
          expect(crossTenant._tag).toBe("InvalidCursor");
        })
    );
  }
);
