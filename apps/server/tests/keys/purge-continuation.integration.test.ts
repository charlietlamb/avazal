import { expect } from "bun:test";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { chatScope, orgScope } from "@avazal/crypto/scopes/scope";
import { Database } from "@avazal/db/client";
import { chatMember, dataKey, fileNode } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, TestClock } from "effect";
import { KeyLifecycle } from "../../src/keys/key-lifecycle";
import { purgeScope } from "../../src/keys/repositories/purge-scope";
import { START, seedPurgeData } from "./purge-fixtures";
import { PurgeHarness } from "./purge-harness";

it.live(PurgeHarness, 120_000)("purge continuation", (it) => {
  it.effect("defers a full batch and resumes without stamping early", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(START.getTime());
      const owner = yield* seedPurgeData("batch");
      const db = yield* Database;
      const keys = yield* Keyring;
      const jobs = yield* KeyLifecycle;
      const scope = chatScope(owner.workspaceId);
      yield* keys.create(scope);
      yield* keys.destroy(scope);
      yield* Effect.promise(() =>
        db.insert(chatMember).values(
          Array.from({ length: 500 }, (_, index) => ({
            organizationId: owner.organizationId,
            workspaceId: owner.workspaceId,
            externalId: `extra_${index}`,
            kind: "person",
            name: new Uint8Array([1]),
            fields: new Uint8Array([1]),
            syncedAt: START,
          }))
        )
      );
      yield* TestClock.adjust("31 days");
      expect((yield* jobs.handle({ _tag: "PurgeScope", scope }))._tag).toBe(
        "Defer"
      );
      const pending = yield* Effect.promise(() =>
        db.select().from(dataKey).where(eq(dataKey.scope, scope))
      );
      expect(pending[0]?.purgedAt).toBeNull();
      expect(yield* jobs.handle({ _tag: "PurgeScope", scope })).toEqual({
        _tag: "Done",
      });
      const finished = yield* Effect.promise(() =>
        db.select().from(dataKey).where(eq(dataKey.scope, scope))
      );
      expect(finished[0]?.purgedAt).not.toBeNull();
    })
  );

  it.effect(
    "rechecks queued scopes and does not stamp or commit rows after a blob failure",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(START.getTime());
        const owner = yield* seedPurgeData("failedblob");
        const db = yield* Database;
        const keys = yield* Keyring;
        const jobs = yield* KeyLifecycle;
        const scope = orgScope(owner.organizationId);
        yield* keys.create(scope);
        yield* keys.destroy(scope);
        yield* TestClock.adjust("31 days");
        const now = new Date(START.getTime() + 31 * 86_400_000);
        const before = new Date(now.getTime() - 30 * 86_400_000);
        const failed = yield* purgeScope(
          scope,
          before,
          now,
          Effect.dieMessage("blob unavailable")
        ).pipe(Effect.exit);
        expect(failed._tag).toBe("Failure");
        const rows = yield* Effect.promise(() =>
          db
            .select()
            .from(fileNode)
            .where(eq(fileNode.organizationId, owner.organizationId))
        );
        expect(rows.length).toBe(1);
        const metadata = yield* Effect.promise(() =>
          db.select().from(dataKey).where(eq(dataKey.scope, scope))
        );
        expect(metadata[0]?.purgedAt).toBeNull();
        yield* keys.create(scope);
        expect(yield* jobs.handle({ _tag: "PurgeScope", scope })).toEqual({
          _tag: "Done",
        });
        const kept = yield* Effect.promise(() =>
          db
            .select()
            .from(fileNode)
            .where(eq(fileNode.organizationId, owner.organizationId))
        );
        expect(kept.length).toBe(1);
      })
  );
});
