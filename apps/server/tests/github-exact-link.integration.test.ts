import { expect } from "bun:test";
import { nativeActionReceipt, trigger, workItem } from "@avazal/db/schema";
import { toConversationId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { eq, sql } from "drizzle-orm";
import { Effect, Redacted } from "effect";
import { raceTransactions } from "../../../packages/agents/tests/support/native-github-fixture";
import { apiWithoutWorker } from "./api-client";
import { exactLinkFixture } from "./github-exact-link-fixture";

it.live(apiWithoutWorker(), 60_000)(
  "offline GitHub exact link and receipt",
  (it) => {
    it.effect(
      "rolls back the Development insert when the real receipt insert fails, then retries",
      () =>
        Effect.scoped(
          Effect.gen(function* () {
            const f = yield* exactLinkFixture(702_001);
            const selection = yield* f.selection("rollback");
            expect(
              (yield* f.store.admitVerifiedNative(f.event, selection))._tag
            ).toBe("Admitted");
            const claim = yield* f.claim("rollback");
            const [item] = f.items;
            const write = yield* f.prepare(claim);
            const apply = () => f.db.transaction(write);
            yield* Effect.promise(async () => {
              await f.db.execute(
                sql`alter table ${nativeActionReceipt} add constraint fake_receipt_failure check (false) not valid`
              );
              try {
                await expect(apply()).rejects.toMatchObject({
                  cause: { code: "23514", constraint: "fake_receipt_failure" },
                });
              } finally {
                await f.db.execute(
                  sql`alter table ${nativeActionReceipt} drop constraint fake_receipt_failure`
                );
              }
            });
            expect(
              yield* f.development.read(f.organizationId, item)
            ).toBeUndefined();
            expect(yield* f.receipts).toEqual([]);
            const retry = yield* f.prepare(claim);
            expect(yield* Effect.promise(() => f.db.transaction(retry))).toBe(
              "linked"
            );
            expect(
              (yield* f.development.read(f.organizationId, item))?.projection
            ).toMatchObject({
              kind: "pull",
              version: 1,
              selectedPullId: null,
              pulls: [{ id: "770", state: "merged" }],
            });
            expect(yield* f.receipts).toMatchObject([
              {
                organizationId: f.organizationId,
                repositoryId: 77,
                pullRequestId: 770,
                outcome: "linked",
              },
            ]);
            expect(
              yield* Effect.promise(() =>
                f.db
                  .select({ completionVersion: workItem.completionVersion })
                  .from(workItem)
                  .where(eq(workItem.id, item))
              )
            ).toEqual([{ completionVersion: 0 }]);
          })
        )
    );

    it.effect(
      "serializes overlapping rules and consumes only one effect across delivery and run replay",
      () =>
        Effect.scoped(
          Effect.gen(function* () {
            const f = yield* exactLinkFixture(702_002);
            const first = yield* f.selection("first");
            const second = yield* f.selection("second");
            const admission = yield* f.store.admitVerifiedNative(
              f.event,
              first
            );
            if (admission._tag !== "Admitted") {
              return yield* Effect.dieMessage("Missing GitHub admission");
            }
            const a = yield* f.claim("first");
            expect(
              (yield* f.store.admitVerifiedNative(f.event, second))._tag
            ).toBe("Admitted");
            const b = yield* f.claim("second");
            yield* f.worker.process(yield* f.send(77));
            expect(yield* f.read).toHaveLength(1);
            expect(yield* f.store.admitVerifiedNative(f.event, first)).toEqual({
              ...admission,
              _tag: "Existing",
            });
            const [left, right] = f.items;
            const writeFirst = yield* f.prepare(a, left);
            const writeSecond = yield* f.prepare(b, right);
            expect(
              yield* Effect.promise(() =>
                raceTransactions(
                  f.db,
                  async (tx) => {
                    expect(await writeFirst(tx)).toBe("linked");
                    return () => Promise.resolve();
                  },
                  writeSecond
                )
              )
            ).toBe("replay");
            expect(
              (yield* f.development.read(f.organizationId, left))?.revision
            ).toBe(1);
            expect(
              yield* f.development.read(f.organizationId, right)
            ).toBeUndefined();
            expect(yield* f.receipts).toHaveLength(1);
            expect(
              yield* Effect.promise(() => f.db.transaction(writeFirst))
            ).toBe("replay");
          })
        )
    );

    it.effect(
      "preserves manual Development and refuses stale scope, rule revision and installation authority without a receipt",
      () =>
        Effect.scoped(
          Effect.gen(function* () {
            const f = yield* exactLinkFixture(702_003);
            const selection = yield* f.selection("manual");
            expect(
              (yield* f.store.admitVerifiedNative(f.event, selection))._tag
            ).toBe("Admitted");
            const claim = yield* f.claim("manual");
            const [manual, empty] = f.items;
            const evidence = yield* f.resolve;
            const { fact, projection } = Redacted.value(evidence);
            const manualTarget = {
              organizationId: f.organizationId,
              workItemId: manual,
              conversationId: toConversationId("chcv_exact_link_fixture"),
              linkedByUserId: f.owner.userId,
              installationId: fact.installationId,
              repositoryId: fact.repositoryId,
              observedAt: fact.receivedAt,
            };
            expect(
              yield* f.development.link(
                manualTarget,
                { ...projection, kind: "branch", pulls: [] },
                null
              )
            ).not.toBeNull();
            const writeManual = yield* f.prepare(claim, manual);
            const writeEmpty = yield* f.prepare(claim, empty);
            const apply = () =>
              Effect.promise(() => f.db.transaction(writeEmpty));
            expect(
              yield* Effect.promise(() => f.db.transaction(writeManual))
            ).toBe("blocked");
            expect(
              (yield* f.development.read(f.organizationId, manual))?.projection
                ?.kind
            ).toBe("branch");
            expect(
              yield* f.development.link(manualTarget, projection, 1)
            ).not.toBeNull();
            expect(yield* apply()).toBe("already-linked");
            f.project.scope = "another-project";
            expect(yield* apply()).toBe("stale");
            f.project.scope = selection.scope.projectScope;
            f.project.deny = true;
            expect(yield* apply()).toBe("stale");
            f.project.deny = false;
            f.project.revision = "revision-two";
            expect(yield* apply()).toBe("stale");
            f.project.revision =
              Redacted.value(evidence).authority.projectRevision;
            yield* f.updateGrant({ repositoryIds: ["78"] });
            expect(yield* apply()).toBe("stale");
            yield* f.updateGrant({
              repositoryIds: ["77", "78"],
              boundAt: new Date(fact.receivedAt.getTime() + 1000),
            });
            expect(yield* apply()).toBe("stale");
            yield* f.updateGrant({
              boundAt: new Date(
                Redacted.value(evidence).authority.grantBoundAtMs
              ),
            });
            expect(yield* apply()).toBe("already-linked");
            yield* Effect.promise(() =>
              f.db
                .update(trigger)
                .set({ revision: 2 })
                .where(eq(trigger.id, selection.ruleId))
            );
            expect(yield* apply()).toBe("stale");
            expect(
              yield* f.development.read(f.organizationId, empty)
            ).toBeUndefined();
            expect(yield* f.receipts).toEqual([]);
          })
        )
    );
  }
);
