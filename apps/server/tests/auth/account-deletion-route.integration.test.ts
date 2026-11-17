import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { session } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { apiClient, apiWithoutWorker } from "../api-client";
import { signUpAsOwner } from "../worker/worker-harness";

it.live(apiWithoutWorker(), 120_000)("account deletion routes", (it) => {
  it.effect(
    "exposes status, schedules idempotently, cancels and returns typed validation errors",
    () =>
      Effect.gen(function* () {
        const signed = yield* signUpAsOwner("deletionroute");
        const call = yield* apiClient(signed.session);
        const db = yield* Database;
        const now = yield* Clock.currentTimeMillis;
        const request = (confirmation: string) =>
          call("/v1/account/deletion", {
            method: "POST",
            body: JSON.stringify({ confirmation }),
          });
        expect(
          (yield* call("/v1/account/deletion")).body.scheduledAt
        ).toBeNull();
        const wrong = yield* request("wrong");
        expect(wrong.status).toBe(400);
        expect(wrong.body._tag).toBe("AccountConfirmationMismatch");
        yield* Effect.promise(() =>
          db
            .update(session)
            .set({ createdAt: new Date(now - 86_400_001) })
            .where(eq(session.userId, signed.owner.userId))
        );
        const stale = yield* request("deletionroute@acme.test");
        expect(stale.status).toBe(403);
        expect(stale.body._tag).toBe("ReauthenticationRequired");
        yield* Effect.promise(() =>
          db
            .update(session)
            .set({ createdAt: new Date(now) })
            .where(eq(session.userId, signed.owner.userId))
        );
        const scheduled = yield* request("DELETIONROUTE@ACME.TEST");
        expect(scheduled.status).toBe(200);
        expect(typeof scheduled.body.scheduledAt).toBe("string");
        expect(
          (yield* request("deletionroute@acme.test")).body.scheduledAt
        ).toBe(scheduled.body.scheduledAt);
        expect(
          (yield* call("/v1/account/deletion", { method: "DELETE" })).body
            .scheduledAt
        ).toBeNull();
      }).pipe(Effect.scoped)
  );
});
