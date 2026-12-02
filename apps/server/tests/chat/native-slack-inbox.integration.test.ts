import { expect } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { SealedConnections } from "@avazal/agents/repositories/sealed-rows";
import { TriggerStore } from "@avazal/ambient/repositories/trigger-store";
import { TriggerDispatch } from "@avazal/ambient/services/dispatch/trigger-dispatch";
import { Triggers } from "@avazal/ambient/services/triggers";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  agentConnection,
  agentRun,
  chatAccount,
  chatDelivery,
  nativeSlackInbox,
} from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { AgentConnectionId, AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import { SlackMemberId, toAccountId } from "@avazal/schema/chat/ids";
import { signBody } from "@avazal/slack/auth/signature";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Clock, Effect, Layer, Option, Redacted, Schema } from "effect";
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
  it.effect(
    "recovers after chat dedup without a queue consumer, never reselecting edited or disabled rules",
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
        const selected = [stable.id, edited.id, disabled.id, revised.id].sort();
        const fake = yield* SlackFake;
        const posted = yield* fake.post({
          channel: SLACK.general,
          user: SLACK.bob,
          text: "The signed event must survive a restart after chat import.",
        });
        const rawBody = JSON.stringify(posted.envelope);
        const deliver = yield* signedDelivery(rawBody);
        expect((yield* deliver).status).toBe(200);

        const inbox = yield* NativeSlackInboxStore;
        const key = eq(nativeSlackInbox.workspaceId, linked.workspaceId);
        const entries = Effect.promise(() =>
          db.select().from(nativeSlackInbox).where(key)
        );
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
        const marker = yield* Effect.promise(() =>
          db
            .select()
            .from(chatDelivery)
            .where(
              and(
                eq(chatDelivery.provider, "slack"),
                eq(
                  chatDelivery.deliveryId,
                  `${linked.workspaceId}:${pending.deliveryId}`
                )
              )
            )
        );
        expect(marker).toHaveLength(1);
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
        expect((yield* deliver).status).toBe(200);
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

        expect((yield* deliver).status).toBe(200);
        yield* scan;
        expect(yield* runs).toEqual(admitted);
        expect(yield* entries).toHaveLength(1);
      }).pipe(Effect.scoped)
  );
});
