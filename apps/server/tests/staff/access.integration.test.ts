import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { user } from "@avazal/db/schema";
import { LedgerDatabaseLive } from "@avazal/ledger/db/ledger-database";
import { LedgerMigrated } from "@avazal/ledger/db/ledger-migrated";
import { signUp } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { ApiHarness, apiClient } from "../api-client";
import { authSession } from "../worker/worker-harness";

const usageStatus = (email?: string, verified = true) =>
  Effect.gen(function* () {
    const session = yield* authSession;
    if (email !== undefined) {
      yield* signUp(session, email);
      const db = yield* Database;
      yield* Effect.promise(() =>
        db
          .update(user)
          .set({ emailVerified: verified })
          .where(eq(user.email, email))
      );
    }
    const call = yield* apiClient(session);
    return (yield* call("/v1/staff/usage")).status;
  }).pipe(Effect.scoped);

const Harness = LedgerMigrated.pipe(
  Layer.provideMerge(LedgerDatabaseLive),
  Layer.provideMerge(ApiHarness)
);

it.live(Harness, 180_000)("staff usage access", (it) => {
  it.effect("rejects signed-out requests", () =>
    Effect.map(usageStatus(), (status) => expect(status).toBe(401))
  );

  it.effect("rejects other domains and unverified staff emails", () =>
    Effect.gen(function* () {
      expect(yield* usageStatus("someone@acme.test")).toBe(403);
      expect(yield* usageStatus("someone@avazal.com.evil.test")).toBe(403);
      expect(yield* usageStatus("unverified@avazal.com", false)).toBe(403);
    })
  );

  it.effect("serves verified avazal.com staff", () =>
    Effect.map(usageStatus("staff@avazal.com"), (status) =>
      expect(status).toBe(200)
    )
  );
});
