import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { auditEvents, member } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "../api-client";
import { authSession, signUpAsOwner } from "../worker/worker-harness";

it.live(ApiHarness, 60_000)("audit history API", (it) => {
  it.effect(
    "requires audit permission, ignores client tenant ids, validates pagination and attributes auth mutations",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { session, owner } = yield* signUpAsOwner("audit-owner");
        const call = yield* apiClient(session);
        const other = yield* signUpAsOwner("other-audit-owner");
        const foreignCall = yield* apiClient(other.session);
        const anonymous = yield* apiClient(yield* authSession);
        expect((yield* anonymous("/v1/settings/audit")).status).toBe(401);
        const own = yield* call("/v1/settings/audit");
        expect(own.status).toBe(200);
        expect(own.body.items.length).toBeGreaterThan(0);
        expect(
          own.body.items.some(
            (item: { event: { _tag: string } }) =>
              item.event._tag === "SessionActivated"
          )
        ).toBe(true);
        const foreign = yield* foreignCall(
          `/v1/settings/audit?organizationId=${owner.organizationId}`
        );
        expect(foreign.status).toBe(200);
        const ownIds = new Set(
          own.body.items.map((item: { id: string }) => item.id)
        );
        expect(
          foreign.body.items.some((item: { id: string }) => ownIds.has(item.id))
        ).toBe(false);
        expect((yield* call("/v1/settings/audit?limit=101")).status).toBe(400);
        expect(
          (yield* call("/v1/settings/audit?since=not-a-date")).status
        ).toBe(400);
        expect((yield* call("/v1/settings/audit?kind=unknown")).status).toBe(
          400
        );
        expect(
          (yield* call(
            "/v1/settings/audit?since=2020-01-01T00%3A00%3A00.000Z&until=2099-01-01T00%3A00%3A00.000Z&kind=MemberJoined"
          )).status
        ).toBe(200);
        expect((yield* call("/v1/settings/audit?cursor=invalid")).status).toBe(
          400
        );
        const invited = yield* call("/api/auth/organization/invite-member", {
          method: "POST",
          headers: { origin: "http://localhost:3005" },
          body: JSON.stringify({
            email: "audit-target@elsewhere.test",
            role: "member",
            organizationId: owner.organizationId,
          }),
        });
        expect(invited.status).toBe(200);
        const recorded = yield* Effect.promise(() =>
          db
            .select()
            .from(auditEvents)
            .where(eq(auditEvents.kind, "InvitationCreated"))
        );
        expect(
          recorded.find((row) => row.organizationId === owner.organizationId)
            ?.actor
        ).toEqual({ _tag: "Member", userId: owner.userId });
        const key = yield* call("/v1/agents/keys", {
          method: "POST",
          body: JSON.stringify({ name: "audit-key", scopes: ["mail:read"] }),
        });
        expect(key.status).toBe(201);
        expect(
          (yield* call(`/v1/agents/keys/${key.body.key.id}`, {
            method: "DELETE",
          })).status
        ).toBe(204);
        const keyEvents = yield* Effect.promise(() =>
          db
            .select()
            .from(auditEvents)
            .where(eq(auditEvents.organizationId, owner.organizationId))
        );
        for (const kind of ["KeyCreated", "KeyRevoked"]) {
          expect(keyEvents.find((row) => row.kind === kind)?.actor).toEqual({
            _tag: "Member",
            userId: owner.userId,
          });
        }
        yield* Effect.promise(() =>
          db
            .update(member)
            .set({ role: "member" })
            .where(eq(member.userId, owner.userId))
        );
        expect((yield* call("/v1/settings/audit")).status).toBe(403);
        yield* Effect.promise(() =>
          db
            .update(member)
            .set({ role: "admin" })
            .where(eq(member.userId, owner.userId))
        );
        expect((yield* call("/v1/settings/audit")).status).toBe(200);
      }).pipe(Effect.scoped)
  );
});
