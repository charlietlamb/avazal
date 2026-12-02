import { expect } from "bun:test";
import { TriggerStore } from "@avazal/ambient/repositories/trigger-store";
import { ingestPayloads } from "@avazal/chat-sync/repositories/ingest-payload";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { Keyring } from "@avazal/crypto/keys/keyring";
import { restoreDrill } from "@avazal/crypto/rotation/restore-drill";
import { chatScope } from "@avazal/crypto/scopes/scope";
import { sealedRegistry } from "@avazal/crypto/sealing/sealed-registry";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  agentRun,
  chatDelivery,
  chatMessage,
  nativeSlackInbox,
} from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { it } from "@avazal/testing/effect-test";
import { and, eq, inArray } from "drizzle-orm";
import {
  Clock,
  Duration,
  Effect,
  Option,
  TestClock,
  TestContext,
} from "effect";
import { makeNativeSlackInboxRecovery } from "../../src/chat/native-slack-inbox-recovery";
import { KeyLifecycle } from "../../src/keys/key-lifecycle";
import {
  NativeSlackInboxStore,
  SealedNativeSlackInbox,
} from "../../src/repositories/native-slack-inbox-store";
import { openWorkspace } from "../worker/worker-harness";
import { connectSlack, SLACK } from "./chat-write-harness";
import {
  makeInboxHarness,
  pinnedSlackDraft,
  signedDelivery,
} from "./native-slack-inbox-harness";

const { allowed, harness } = makeInboxHarness();
const RETENTION = Duration.toMillis("7 days");

const atTime = <A, E, R>(now: number, effect: Effect.Effect<A, E, R>) =>
  TestClock.setTime(now).pipe(
    Effect.zipRight(effect),
    Effect.provide(TestContext.TestContext)
  );

it.live(harness, 90_000)("native Slack inbox retention", (it) => {
  it.effect(
    "claims only fresh rows and scrubs expired due and leased rows",
    () =>
      Effect.gen(function* () {
        const linked = yield* connectSlack("native-inbox-retention");
        const inbox = yield* NativeSlackInboxStore;
        const db = yield* Database;
        const workspaceId = linked.workspaceId;
        const scope = chatScope(workspaceId);
        const keys = yield* Keyring;
        const rotation = yield* KeyLifecycle;
        const fixtures = [
          { deliveryId: "fresh", ageOffset: 1, dueOffset: 0 },
          { deliveryId: "exact", ageOffset: 0, dueOffset: 0 },
          { deliveryId: "expired-lease", ageOffset: -1, dueOffset: 60_000 },
        ];
        for (const { deliveryId } of fixtures) {
          expect(
            yield* inbox.insert(
              { workspaceId, deliveryId },
              { rawBody: "fixture", selections: [] }
            )
          ).toBe(true);
        }
        const oldKey = (yield* keys.forScope(scope)).current.id;
        yield* rotation.rotate(scope);
        const now = yield* Clock.currentTimeMillis;
        const cutoff = now - RETENTION;
        for (const { deliveryId, ageOffset, dueOffset } of fixtures) {
          yield* Effect.promise(() =>
            db
              .update(nativeSlackInbox)
              .set({
                receivedAt: new Date(cutoff + ageOffset),
                availableAt: new Date(now + dueOffset),
              })
              .where(
                and(
                  eq(nativeSlackInbox.workspaceId, workspaceId),
                  eq(nativeSlackInbox.deliveryId, deliveryId)
                )
              )
          );
        }
        const rowsOfWorkspace = Effect.promise(() =>
          db
            .select()
            .from(nativeSlackInbox)
            .where(eq(nativeSlackInbox.workspaceId, workspaceId))
            .orderBy(nativeSlackInbox.deliveryId)
        );
        const drill = yield* atTime(
          now,
          restoreDrill(sealedRegistry([SealedNativeSlackInbox]))
        );
        expect(drill.tables.native_slack_inbox).toEqual({
          opened: 1,
          destroyed: 0,
          failed: 0,
        });

        const beforeRotation = yield* rowsOfWorkspace;
        const rotate = rotation.handle({
          _tag: "RotateScopeKey",
          scope,
          keyId: oldKey,
        });
        yield* atTime(now, rotate);
        const rotated = yield* rowsOfWorkspace;
        for (const [index, row] of rotated.entries()) {
          const before = beforeRotation[index]?.payload;
          if (row.deliveryId === "fresh") {
            expect(row.payload).not.toEqual(before);
          } else {
            expect(row.payload).toEqual(before);
          }
        }

        const [claimed, concurrentClaim] = yield* atTime(
          now,
          Effect.all([inbox.claim(), inbox.claim(), rotate], {
            concurrency: 3,
          })
        );
        expect(
          [...claimed, ...concurrentClaim].map(({ deliveryId }) => deliveryId)
        ).toEqual(["fresh"]);
        const rows = yield* rowsOfWorkspace;
        for (const fixture of fixtures.slice(1)) {
          expect(
            rows.find(({ deliveryId }) => deliveryId === fixture.deliveryId)
          ).toMatchObject({
            workspaceId,
            deliveryId: fixture.deliveryId,
            receivedAt: new Date(cutoff + fixture.ageOffset),
            availableAt: null,
            payload: null,
          });
        }
        yield* atTime(now, rotate);
        expect(yield* rowsOfWorkspace).toEqual(rows);
        yield* inbox.complete(
          { workspaceId, deliveryId: "expired-lease" },
          new Date(now + 60_000)
        );
        expect(yield* rowsOfWorkspace).toEqual(rows);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "admits before cutoff but never admits a late lease or replays expired tombstones",
    () =>
      Effect.gen(function* () {
        const slug = "native-inbox-expiry";
        const linked = yield* connectSlack(slug);
        const owner = Option.getOrThrow(
          yield* openWorkspace(`${slug}@acme.test`)
        );
        allowed.add(owner.organizationId);
        const db = yield* Database;
        const inbox = yield* NativeSlackInboxStore;
        const ingest = yield* ChatIngest;
        const payloads = yield* ingestPayloads;
        const fake = yield* SlackFake;
        const trigger = yield* (yield* TriggerStore).insert(
          owner,
          yield* pinnedSlackDraft(linked),
          true
        );
        const workspaceId = linked.workspaceId;
        const conversationId = linked.conversationOf(SLACK.general);
        const posts = yield* Effect.forEach(
          ["fresh", "late lease", "already expired"],
          (text) => fake.post({ channel: SLACK.general, user: SLACK.bob, text })
        );
        const now = yield* Clock.currentTimeMillis;
        const receipts = yield* Effect.forEach(posts, (post, index) =>
          Effect.gen(function* () {
            const deliveryId = post.envelope.event_id;
            const ref = { workspaceId, deliveryId };
            const rawBody = JSON.stringify(post.envelope);
            const sealed = yield* payloads.seal(ref, rawBody);
            const deliver = yield* signedDelivery(rawBody);
            expect((yield* deliver).status).toBe(200);
            const key = and(
              eq(nativeSlackInbox.workspaceId, workspaceId),
              eq(nativeSlackInbox.deliveryId, deliveryId)
            );
            const receivedAt = new Date(now - RETENTION + [1, 2, -1][index]);
            const row = Effect.promise(() =>
              db.select().from(nativeSlackInbox).where(key)
            );
            const [accepted] = yield* row;
            if (!accepted?.payload) {
              return yield* Effect.dieMessage("Missing durable fixture");
            }
            const [opened] = yield* (yield* SealedTables).open(
              SealedNativeSlackInbox,
              [accepted]
            );
            expect(
              opened?.payload?.selections.map(({ triggerId }) => triggerId)
            ).toEqual([trigger.id]);
            yield* Effect.promise(() =>
              db
                .update(nativeSlackInbox)
                .set({
                  receivedAt,
                  availableAt: new Date(now + [0, 1, 5000][index]),
                })
                .where(key)
            );
            return {
              deliveryId,
              rawBody,
              sealed,
              receivedAt,
              row,
              ts: post.ts,
            };
          })
        );
        const [fresh, late] = receipts;
        const expired = receipts.slice(1);
        const runs = Effect.promise(() =>
          db
            .select()
            .from(agentRun)
            .where(eq(agentRun.organizationId, owner.organizationId))
        );
        const scan = yield* makeNativeSlackInboxRecovery;
        yield* atTime(now, scan);
        const admitted = yield* runs;
        expect(admitted.map(({ triggerId }) => triggerId)).toEqual([
          trigger.id,
        ]);
        expect((yield* fresh.row)[0]).toMatchObject({
          payload: null,
          availableAt: null,
        });

        const claimedBeforeCutoff = yield* atTime(now + 1, inbox.claim());
        expect(claimedBeforeCutoff.map(({ deliveryId }) => deliveryId)).toEqual(
          [late.deliveryId]
        );
        const [lease] = claimedBeforeCutoff;
        if (lease === undefined) {
          return yield* Effect.dieMessage("Missing pre-cutoff lease");
        }
        expect(lease).not.toHaveProperty("payload");
        const opened = yield* atTime(
          now + 1,
          inbox.open(lease, lease.leaseUntil)
        );
        expect(opened?.payload?.rawBody).toBe(late.rawBody);
        expect(
          yield* atTime(
            now + 1,
            inbox.open(lease, new Date(lease.leaseUntil.getTime() + 1))
          )
        ).toBeUndefined();
        for (const time of [now + 2, now + 3]) {
          expect(
            yield* atTime(time, inbox.open(lease, lease.leaseUntil))
          ).toBeUndefined();
        }
        const delayedScan = yield* makeNativeSlackInboxRecovery.pipe(
          Effect.provideService(NativeSlackInboxStore, {
            ...inbox,
            claim: () => Effect.succeed(claimedBeforeCutoff),
          })
        );
        yield* atTime(now + 2, delayedScan);
        expect(yield* runs).toEqual(admitted);
        yield* atTime(now + 2, scan);
        for (const { row, deliveryId, receivedAt } of expired) {
          expect(yield* row).toEqual([
            {
              workspaceId,
              deliveryId,
              receivedAt,
              legacyOwned: false,
              availableAt: null,
              payload: null,
            },
          ]);
        }
        const expiredIds = expired.map(
          ({ deliveryId }) => `${workspaceId}:${deliveryId}`
        );
        const markerKey = and(
          eq(chatDelivery.provider, "slack"),
          inArray(chatDelivery.deliveryId, expiredIds)
        );
        yield* Effect.promise(() =>
          db
            .insert(chatDelivery)
            .values(
              expiredIds.map((deliveryId) => ({
                provider: "slack",
                deliveryId,
                receivedAt: new Date(now),
              }))
            )
            .onConflictDoNothing()
        );
        yield* Effect.promise(() => db.delete(chatDelivery).where(markerKey));
        for (const { rawBody } of expired) {
          const deliver = yield* signedDelivery(rawBody);
          expect((yield* deliver).status).toBe(200);
        }
        allowed.delete(owner.organizationId);
        for (const { deliveryId, row, rawBody, sealed } of expired) {
          const [before] = yield* row;
          const deliver = yield* signedDelivery(rawBody);
          expect((yield* deliver).status).toBe(200);
          expect(
            yield* ingest.receive(
              "slack",
              { headers: {}, rawBody },
              { trusted: true }
            )
          ).toMatchObject({ applied: 0, enqueued: 0 });
          yield* ingest.processSealed(workspaceId, "slack", deliveryId, sealed);
          expect(yield* row).toEqual([before]);
        }
        yield* scan;
        expect(
          yield* Effect.promise(() =>
            db.select().from(chatDelivery).where(markerKey)
          )
        ).toEqual([]);
        expect(
          yield* Effect.promise(() =>
            db
              .select()
              .from(chatMessage)
              .where(
                and(
                  eq(chatMessage.conversationId, conversationId),
                  inArray(
                    chatMessage.externalId,
                    expired.map(({ ts }) => ts)
                  )
                )
              )
          )
        ).toEqual([]);
        expect(yield* runs).toEqual(admitted);
      }).pipe(Effect.scoped)
  );
});
