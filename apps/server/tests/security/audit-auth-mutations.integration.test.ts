import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { auditEvents, user } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { type ApiCall, ApiHarness, apiClient } from "../api-client";
import { signUpAsOwner } from "../worker/worker-harness";

const post = (call: ApiCall, path: string, body: unknown) =>
  call(`/api/auth/organization/${path}`, {
    method: "POST",
    headers: { origin: "http://localhost:3005" },
    body: JSON.stringify(body),
  });

it.live(ApiHarness, 60_000)("audited auth mutation paths", (it) => {
  it.effect(
    "keeps the authenticated actor through invitation claims and transaction callbacks",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const admin = yield* signUpAsOwner("audit-claim-admin");
        const joiner = yield* signUpAsOwner("audit-claim-joiner");
        const call = yield* apiClient(admin.session);
        const joinCall = yield* apiClient(joiner.session);
        yield* Effect.promise(() =>
          db
            .update(user)
            .set({ emailVerified: true })
            .where(eq(user.id, joiner.owner.userId))
        );
        const canceled = yield* post(call, "invite-member", {
          email: "audit-canceled@elsewhere.test",
          role: "member",
          organizationId: admin.owner.organizationId,
        });
        expect(canceled.status).toBe(200);
        expect(
          (yield* post(call, "cancel-invitation", {
            invitationId: canceled.body.id,
          })).status
        ).toBe(200);
        const accepted = yield* post(call, "invite-member", {
          email: "audit-claim-joiner@acme.test",
          role: "member",
          organizationId: admin.owner.organizationId,
        });
        expect(accepted.status).toBe(200);
        expect(
          (yield* post(joinCall, "accept-invitation", {
            invitationId: accepted.body.id,
          })).status
        ).toBe(200);
        const rows = yield* Effect.promise(() =>
          db
            .select()
            .from(auditEvents)
            .where(eq(auditEvents.organizationId, admin.owner.organizationId))
        );
        expect(
          rows.find(
            ({ kind, event }) =>
              kind === "InvitationChanged" &&
              event.resourceId === canceled.body.id
          )?.actor
        ).toEqual({ _tag: "Member", userId: admin.owner.userId });
        expect(
          rows.find(
            ({ kind, event }) =>
              kind === "InvitationChanged" &&
              event.resourceId === accepted.body.id
          )?.actor
        ).toEqual({ _tag: "Member", userId: joiner.owner.userId });
        for (const kind of ["MemberJoined", "SessionActivated"]) {
          expect(
            rows.find(
              (row) =>
                row.kind === kind &&
                "userId" in row.event &&
                row.event.userId === joiner.owner.userId
            )?.actor
          ).toEqual({ _tag: "Member", userId: joiner.owner.userId });
        }
      }).pipe(Effect.scoped)
  );
});
