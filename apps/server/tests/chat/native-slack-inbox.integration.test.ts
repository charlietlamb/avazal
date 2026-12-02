import { expect } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { SealedConnections } from "@avazal/agents/repositories/sealed-rows";
import { TriggerStore } from "@avazal/ambient/repositories/trigger-store";
import { TriggerDispatch } from "@avazal/ambient/services/dispatch/trigger-dispatch";
import { Triggers } from "@avazal/ambient/services/triggers";
import { ingestPayloads } from "@avazal/chat-sync/repositories/ingest-payload";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  agentConnection,
  agentRun,
  chatAccount,
  chatDelivery,
  chatMessage,
  nativeSlackInbox,
} from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { AgentConnectionId, AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import { SlackMemberId, toAccountId } from "@avazal/schema/chat/ids";
import { signBody } from "@avazal/slack/auth/signature";
import { it } from "@avazal/testing/effect-test";
import { and, eq, sql } from "drizzle-orm";
import { Clock, Duration, Effect, Layer, Option, Redacted, Schema, TestClock, TestContext } from "effect";
import { makeFetch } from "../../src/app";
import { makeNativeSlackInboxRecovery } from "../../src/chat/native-slack-inbox-recovery";
import {
  NativeSlackInboxStore,
  NativeSlackInboxStoreLive,
} from "../../src/repositories/native-slack-inbox-store";
import { UnusedPushVerifier } from "../api-client";
import {
  API_ORIGIN,
  openWorkspace,
  servicesHarness,
  TEST_OUTBOX_CONFIG,
  TEST_SLACK_SIGNING_SECRET,
} from "../worker/worker-harness";
import { connectSlack, SLACK } from "./chat-write-harness";

const allowed = new Set(["org-unallocated"]);
const harness = NativeSlackInboxStoreLive.pipe(
  Layer.provideMerge(
    servicesHarness({ enabled: false }, TEST_OUTBOX_CONFIG, allowed)
  ),
  Layer.provideMerge(UnusedPushVerifier)
);

const signedDelivery = Effect.fn("signedDelivery")(function* (rawBody: string) {
  const fetch = yield* makeFetch;
  const timestamp = String(Math.floor((yield* Clock.currentTimeMillis) / 1000));
  const signature = signBody(TEST_SLACK_SIGNING_SECRET, timestamp, rawBody);
  return Effect.promise(() =>
    fetch(
      new Request(`${API_ORIGIN}/webhooks/slack/events`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-slack-request-timestamp": timestamp,
          "x-slack-signature": signature,
        },
        body: rawBody,
      })
    )
  );
});

it.live(harness, 90_000)("native Slack inbox", (it) => {
  it.effect("claims only fresh rows and scrubs expired due and leased rows", () =>
    Effect.gen(function* () {
      const linked = yield* connectSlack("native-inbox-retention");
      const inbox = yield* NativeSlackInboxStore;
      const db = yield* Database;
      const now = yield* Clock.currentTimeMillis;
      const cutoff = now - Duration.toMillis("7 days");
      const workspaceId = linked.workspaceId;
      const fixtures = [
        { deliveryId: "fresh", receivedAt: new Date(cutoff + 1), availableAt: new Date(now) },
        { deliveryId: "exact", receivedAt: new Date(cutoff), availableAt: new Date(now) },
        { deliveryId: "expired-lease", receivedAt: new Date(cutoff - 1), availableAt: new Date(now + 60_000) },
      ];
      for (const fixture of fixtures) {
        const key = { workspaceId, deliveryId: fixture.deliveryId };
        expect(yield* inbox.insert(key, { rawBody: "fixture", selections: [] })).toBe(true);
        yield* Effect.promise(() =>
          db.update(nativeSlackInbox).set({
            receivedAt: fixture.receivedAt,
            availableAt: fixture.availableAt,
          }).where(and(
            eq(nativeSlackInbox.workspaceId, workspaceId),
            eq(nativeSlackInbox.deliveryId, fixture.deliveryId)
          ))
        );
      }
      const claimed = yield* Effect.gen(function* () {
        yield* TestClock.setTime(now);
        return yield* Effect.all([inbox.claim(), inbox.claim()], { concurrency: 2 });
      }).pipe(Effect.provide(TestContext.TestContext));
      expect(claimed.flat().map(({ deliveryId }) => deliveryId)).toEqual(["fresh"]);
      const rows = yield* Effect.promise(() =>
        db.select().from(nativeSlackInbox).where(eq(nativeSlackInbox.workspaceId, workspaceId))
      );
      for (const fixture of fixtures.slice(1)) {
        expect(rows.find(({ deliveryId }) => deliveryId === fixture.deliveryId)).toMatchObject({
          workspaceId,
          deliveryId: fixture.deliveryId,
          receivedAt: fixture.receivedAt,
          availableAt: null,
          payload: null,
        });
      }
    }).pipe(Effect.scoped)
  );

  it.effect(
    "acknowledges only durable deliveries and recovers pinned rules without a queue consumer",
    () =>
      Effect.gen(function* () {
        const linked = yield* connectSlack("native-inbox");
        const owner = Option.getOrThrow(
          yield* openWorkspace("native-inbox@acme.test")
        );
        allowed.add(owner.organizationId);
        const db = yield* Database;
        const [account] = yield* Effect.promise(() =>
          db
            .select()
            .from(chatAccount)
            .where(eq(chatAccount.workspaceId, linked.workspaceId))
        );
        const conversationId = linked.conversationOf(SLACK.general);
        const draft: TriggerDraft = {
          name: "Pinned Slack",
          scope: "personal",
          when: {
            _tag: "Message",
            conditions: [
              {
                fieldId: "where",
                op: { _tag: "Is", values: [conversationId] },
              },
            ],
          },
          routes: [{ _tag: "Me" }],
          agent: {
            _tag: "Avazal",
            slack: {
              destination: {
                accountId: toAccountId(account?.id),
                workspaceId: linked.workspaceId,
                memberId: SlackMemberId.make(linked.memberId),
              },
              recipe: "forward",
            },
          },
          prompt: "",
        };
        const rules = yield* TriggerStore;
        const stable = yield* rules.insert(owner, draft, true);
        const edited = yield* rules.insert(owner, draft, true);
        const disabled = yield* rules.insert(owner, draft, true);
        const revised = yield* rules.insert(owner, draft, true);
        const newlyEnabled = yield* rules.insert(owner, draft, false);
        const selected = [stable.id, edited.id, disabled.id, revised.id].sort();
        const fake = yield* SlackFake;
        const posted = yield* fake.post({
          channel: SLACK.general,
          user: SLACK.bob,
          text: "The signed event must survive a restart after chat import.",
        });
        const rawBody = JSON.stringify(posted.envelope);
        const deliver = yield* signedDelivery(rawBody);
        const markers = Effect.promise(() =>
          db
            .select()
            .from(chatDelivery)
            .where(
              and(
                eq(chatDelivery.provider, "slack"),
                eq(
                  chatDelivery.deliveryId,
                  `${linked.workspaceId}:${posted.envelope.event_id}`
                )
              )
            )
        );
        const messages = Effect.promise(() =>
          db
            .select()
            .from(chatMessage)
            .where(
              and(
                eq(chatMessage.conversationId, conversationId),
                eq(chatMessage.externalId, posted.ts)
              )
            )
        );
        const inbox = yield* NativeSlackInboxStore;
        const key = eq(nativeSlackInbox.workspaceId, linked.workspaceId);
        const entries = Effect.promise(() =>
          db.select().from(nativeSlackInbox).where(key)
        );
        const failed = yield* Effect.scoped(
          Effect.acquireRelease(
            Effect.promise(() =>
              db.execute(
                sql`alter table native_slack_inbox add constraint reject_new_inbox_rows check (false) not valid`
              )
            ),
            () =>
              Effect.promise(() =>
                db.execute(
                  sql`alter table native_slack_inbox drop constraint reject_new_inbox_rows`
                )
              )
          ).pipe(Effect.zipRight(deliver))
        );
        expect(failed.status).toBe(503);
        expect(yield* entries).toEqual([]);
        expect(yield* markers).toEqual([]);
        expect(yield* messages).toEqual([]);

        expect((yield* deliver).status).toBe(200);
        const [pending] = yield* entries;
        if (!pending?.payload) {
          return yield* Effect.dieMessage(
            "Accepted delivery is missing from the inbox"
          );
        }
        expect(
          Buffer.from(pending.payload).includes(Buffer.from(rawBody))
        ).toBe(false);
        const payload = Option.getOrThrow(
          yield* inbox.open(
            { workspaceId: linked.workspaceId, deliveryId: pending.deliveryId },
            pending.payload
          )
        );
        expect(payload.rawBody).toBe(rawBody);
        expect(
          payload.selections.map(({ triggerId }) => triggerId).sort()
        ).toEqual(selected);
        const [pinned] = payload.selections.filter(
          ({ triggerId }) => triggerId === stable.id
        );
        expect(pinned?.event.conversationId).toBe(conversationId);

        const ingest = yield* ChatIngest;
        const ref = {
          workspaceId: linked.workspaceId,
          deliveryId: posted.envelope.event_id,
        };
        const sealed = yield* (yield* ingestPayloads).seal(ref, rawBody);
        const queuedReplay = ingest.processSealed(
          ref.workspaceId,
          "slack",
          ref.deliveryId,
          sealed
        );
        const directReplay = ingest.receive(
          "slack",
          { headers: {}, rawBody },
          { trusted: true }
        );
        expect(yield* directReplay).toMatchObject({ applied: 0, enqueued: 0 });
        yield* queuedReplay;
        expect(yield* messages).toEqual([]);
        expect(yield* markers).toEqual([]);

        const runs = Effect.promise(() =>
          db
            .select()
            .from(agentRun)
            .where(eq(agentRun.organizationId, owner.organizationId))
        );
        const blockedScan = yield* makeNativeSlackInboxRecovery.pipe(
          Effect.provideService(TriggerDispatch, {
            fire: () => Effect.succeed(false),
          })
        );
        yield* blockedScan;
        expect(yield* markers).toHaveLength(1);
        expect(yield* messages).toHaveLength(1);
        expect(yield* runs).toEqual([]);
        expect((yield* entries)[0]?.payload).not.toBeNull();

        const connectionId = AgentConnectionId.make("acred_fake");
        const at = new Date(yield* Clock.currentTimeMillis);
        const [credential] = yield* (yield* SealedTables).seal(
          SealedConnections,
          [
            {
              id: connectionId,
              organizationId: owner.organizationId,
              ownerUserId: owner.userId,
              provider: "anthropic",
              accessKind: "key",
              label: "Fixture connection",
              principal: "Fixture owner",
              hint: "fake",
              shared: false,
              status: "ok",
              secret: { _tag: "Key", key: Redacted.make("fixture-unused-key") },
              targets: [{ id: "fake", label: "Fake" }],
              createdAt: at,
              updatedAt: at,
            },
          ]
        );
        if (credential === undefined || pinned === undefined) {
          return yield* Effect.dieMessage("Missing fixture");
        }
        yield* Effect.promise(() =>
          db.insert(agentConnection).values(credential)
        );
        yield* rules.update(owner.organizationId, edited.id, {
          ...draft,
          agent: {
            _tag: "Connected",
            connectionId,
            targetId: "fake",
          },
        });
        yield* (yield* Triggers).toggle(owner, disabled.id, false);
        yield* rules.update(owner.organizationId, revised.id, {
          ...draft,
          name: "New revision",
        });
        yield* rules.setEnabled(owner.organizationId, newlyEnabled.id, true);
        expect((yield* entries)[0]?.payload).toEqual(pending.payload);

        yield* Effect.promise(() =>
          db
            .update(nativeSlackInbox)
            .set({ availableAt: new Date(0) })
            .where(key)
        );
        const scan = yield* makeNativeSlackInboxRecovery;
        yield* Effect.all([scan, scan], { concurrency: 2 });
        yield* (yield* TriggerDispatch).fire(edited.id, {
          _tag: "Matched",
          conversationId,
          messageId: pinned.event.messageId,
          threadId: pinned.event.threadRootId,
        });
        const admitted = yield* runs;
        expect(admitted.map(({ triggerId }) => triggerId)).toEqual([stable.id]);
        const run = Option.getOrThrow(
          yield* (yield* RunStore).find(
            owner,
            Schema.decodeUnknownSync(AgentRunId)(admitted[0]?.id)
          )
        );
        expect(run.nativeInput).toMatchObject({
          ruleRevision: pinned.revision,
          event: pinned.event,
        });
        expect(admitted[0]?.executor).toBe("native");
        expect((yield* entries)[0]).toMatchObject({
          availableAt: null,
          payload: null,
        });

        const imported = yield* messages;
        yield* Effect.promise(() =>
          db
            .delete(chatDelivery)
            .where(
              and(
                eq(chatDelivery.provider, "slack"),
                eq(
                  chatDelivery.deliveryId,
                  `${ref.workspaceId}:${ref.deliveryId}`
                )
              )
            )
        );
        allowed.delete(owner.organizationId);
        const [first, second, direct] = yield* Effect.all(
          [deliver, deliver, directReplay, queuedReplay, scan],
          { concurrency: "unbounded" }
        );
        expect([first.status, second.status]).toEqual([200, 200]);
        expect(direct).toMatchObject({ applied: 0, enqueued: 0 });
        expect(yield* messages).toEqual(imported);
        expect(yield* markers).toEqual([]);
        expect(yield* runs).toEqual(admitted);
        expect(yield* entries).toHaveLength(1);
      }).pipe(Effect.scoped)
  );
});
