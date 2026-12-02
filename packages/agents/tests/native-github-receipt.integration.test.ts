import { expect } from "bun:test";
import {
  lockNativeAction,
  writeNativeActionReceipt,
} from "@avazal/agents/repositories/native-action-receipt";
import { Database } from "@avazal/db/client";
import { nativeActionReceipt, trigger } from "@avazal/db/schema";
import type { GitHubNativeSelection } from "@avazal/schema/ambient/triggers/native-github";
import { it } from "@avazal/testing/effect-test";
import { eq, sql } from "drizzle-orm";
import { Duration, Effect } from "effect";
import {
  AgentsTestLive,
  expireLease,
  tenancy,
} from "./support/agents-test-live";
import {
  actionKey,
  admit,
  claim,
  githubRule,
  merge,
  updateRule,
  waitForBlockedTransaction,
} from "./support/native-github-fixture";

type ActionClaim = Parameters<typeof lockNativeAction>[1];
type Tx = Parameters<typeof lockNativeAction>[0];

const authorize = (tx: Tx, run: ActionClaim) =>
  lockNativeAction(tx, run, run.input.selection.ruleRevision, actionKey);

const permitFor = async (tx: Tx, run: ActionClaim) => {
  const result = await authorize(tx, run);
  if (result._tag !== "Permit") {
    throw new Error(`Expected permit, got ${result._tag}`);
  }
  return result;
};

const markEffect = (tx: Tx, run: ActionClaim) =>
  tx
    .update(trigger)
    .set({ notifiedAt: merge.occurredAt })
    .where(eq(trigger.id, run.input.selection.ruleId));

const linked = (selection: GitHubNativeSelection) => ({
  organizationId: selection.organizationId,
  ...actionKey,
  outcome: "linked",
});

const receipts = (organizationId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          organizationId: nativeActionReceipt.organizationId,
          repositoryId: nativeActionReceipt.repositoryId,
          pullRequestId: nativeActionReceipt.pullRequestId,
          outcome: nativeActionReceipt.outcome,
        })
        .from(nativeActionReceipt)
        .where(eq(nativeActionReceipt.organizationId, organizationId))
    )
  );

const markers = (organizationId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: trigger.id, notifiedAt: trigger.notifiedAt })
        .from(trigger)
        .where(eq(trigger.organizationId, organizationId))
        .orderBy(trigger.id)
    )
  );

const fixture = (key: string) =>
  Effect.gen(function* () {
    const { alice, carol } = yield* tenancy(key);
    const selection = yield* githubRule(alice);
    const runId = yield* admit(selection);
    return { alice, carol, runId, selection, db: yield* Database };
  });

it.live(AgentsTestLive)("native GitHub action receipts", (it) => {
  it.effect(
    "commits and rolls back the synthetic side effect and receipt together",
    () =>
      Effect.gen(function* () {
        const { db, selection } = yield* fixture("github-receipt-atomic");
        const run = yield* claim("atomic-worker");
        const rollback = new Error("force rollback after both writes");
        const apply = async (tx: Tx) => {
          const permit = await permitFor(tx, run);
          await markEffect(tx, run);
          await writeNativeActionReceipt(tx, permit, "linked");
        };
        yield* Effect.promise(() =>
          expect(
            db.transaction(async (tx) => {
              await apply(tx);
              throw rollback;
            })
          ).rejects.toBe(rollback)
        );
        expect(yield* receipts(selection.organizationId)).toEqual([]);
        expect(yield* markers(selection.organizationId)).toEqual([
          { id: selection.ruleId, notifiedAt: null },
        ]);

        yield* Effect.promise(() => db.transaction(apply));
        expect(yield* receipts(selection.organizationId)).toEqual([
          linked(selection),
        ]);
        expect(yield* markers(selection.organizationId)).toEqual([
          { id: selection.ruleId, notifiedAt: merge.occurredAt },
        ]);
        expect(
          yield* Effect.promise(() =>
            db.transaction((tx) => authorize(tx, run))
          )
        ).toEqual({
          _tag: "Existing",
          outcome: "linked",
        });
      })
  );

  it.effect(
    "serializes overlapping rules for one canonical PR without sharing receipts across workspaces",
    () =>
      Effect.gen(function* () {
        const { db, alice, carol, selection } = yield* fixture(
          "github-receipt-race"
        );
        const first = yield* claim("race-first");
        const overlapping = yield* githubRule(alice, "overlap");
        yield* admit(overlapping, { ...merge, mergeSha: "d".repeat(40) });
        const second = yield* claim("race-second");

        const firstReady = Promise.withResolvers<void>();
        const secondPid = Promise.withResolvers<number>();
        const releaseFirst = Promise.withResolvers<void>();
        const race = async () => {
          const winner = db.transaction(async (tx) => {
            const permit = await permitFor(tx, first);
            firstReady.resolve();
            await releaseFirst.promise;
            await markEffect(tx, first);
            await writeNativeActionReceipt(tx, permit, "linked");
          });
          const contender = firstReady.promise.then(() =>
            db.transaction(async (tx) => {
              const { rows } = await tx.execute<{ pid: number }>(
                sql`select pg_backend_pid() as pid`
              );
              secondPid.resolve(rows[0]?.pid ?? 0);
              const result = await authorize(tx, second);
              if (result._tag === "Permit") {
                await markEffect(tx, second);
                await writeNativeActionReceipt(tx, result, "linked");
              }
              return result;
            })
          );
          const overlap = secondPid.promise
            .then((pid) =>
              Effect.runPromise(waitForBlockedTransaction(db, pid))
            )
            .finally(() => releaseFirst.resolve());
          try {
            const [, result] = await Promise.all([winner, contender, overlap]);
            return result;
          } finally {
            firstReady.resolve();
            releaseFirst.resolve();
          }
        };

        expect(yield* Effect.promise(race)).toEqual({
          _tag: "Existing",
          outcome: "linked",
        });
        expect(yield* receipts(selection.organizationId)).toEqual([
          linked(selection),
        ]);
        expect(yield* markers(selection.organizationId)).toEqual([
          { id: overlapping.ruleId, notifiedAt: null },
          { id: selection.ruleId, notifiedAt: merge.occurredAt },
        ]);

        const other = yield* githubRule(carol);
        yield* admit(other);
        const otherClaim = yield* claim("race-other-workspace");
        yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            const permit = await permitFor(tx, otherClaim);
            await markEffect(tx, otherClaim);
            await writeNativeActionReceipt(tx, permit, "linked");
          })
        );
        expect(yield* receipts(other.organizationId)).toEqual([linked(other)]);
      })
  );

  it.effect(
    "rejects mismatched action keys, revisions and expired claims even after the same owner reclaims",
    () =>
      Effect.gen(function* () {
        const { db, runId, selection } = yield* fixture("github-receipt-stale");
        const first = yield* claim("same-owner");
        const stale = { _tag: "Stale" };
        yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            const revision = selection.ruleRevision;
            expect(
              await lockNativeAction(tx, first, revision, {
                ...actionKey,
                repositoryId: actionKey.repositoryId + 1,
              })
            ).toEqual(stale);
            expect(
              await lockNativeAction(tx, first, revision, {
                ...actionKey,
                pullRequestId: actionKey.pullRequestId + 1,
              })
            ).toEqual(stale);
            expect(
              await lockNativeAction(tx, first, revision + 1, actionKey)
            ).toEqual(stale);
          })
        );

        yield* expireLease(runId);
        const check = (run: ActionClaim) =>
          Effect.promise(() => db.transaction((tx) => authorize(tx, run)));
        expect(yield* check(first)).toEqual(stale);
        const reclaimed = yield* claim(first.leaseOwner, Duration.minutes(10));
        expect(reclaimed.runId).toBe(first.runId);
        expect(reclaimed.leaseUntil).not.toEqual(first.leaseUntil);
        expect(yield* check(first)).toEqual(stale);
        expect(yield* check(reclaimed)).toEqual({ _tag: "Permit" });
        yield* updateRule(selection, { revision: selection.ruleRevision + 1 });
        expect(yield* check(reclaimed)).toEqual(stale);
        expect(yield* receipts(selection.organizationId)).toEqual([]);
      })
  );

  it.effect(
    "rejects writing permits from a different transaction, after use, or after expiry",
    () =>
      Effect.gen(function* () {
        const { db, selection, runId } = yield* fixture(
          "github-receipt-permits"
        );
        const run = yield* claim("permit-worker");
        const rollback = new Error("discard permit and writes");
        yield* Effect.promise(() =>
          expect(
            db.transaction(async (tx) => {
              const permit = await permitFor(tx, run);
              await expect(
                db.transaction((other) =>
                  writeNativeActionReceipt(other, permit, "linked")
                )
              ).rejects.toThrow();
              await writeNativeActionReceipt(tx, permit, "linked");
              await expect(
                writeNativeActionReceipt(tx, permit, "linked")
              ).rejects.toThrow();
              throw rollback;
            })
          ).rejects.toBe(rollback)
        );
        expect(yield* receipts(selection.organizationId)).toEqual([]);

        yield* expireLease(runId);
        const expiring = yield* claim("expiring-worker", Duration.seconds(3));
        yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            const permit = await permitFor(tx, expiring);
            await tx.execute(
              sql`select pg_sleep_until(${expiring.leaseUntil.toISOString()}::timestamptz)`
            );
            await expect(
              writeNativeActionReceipt(tx, permit, "linked")
            ).rejects.toThrow();
          })
        );
        expect(yield* receipts(selection.organizationId)).toEqual([]);
      })
  );
});
