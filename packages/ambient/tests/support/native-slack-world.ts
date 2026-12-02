import { Connections } from "@avazal/agents/repositories/connections";
import { RunStore, RunStoreLive } from "@avazal/agents/repositories/run-store";
import { RunControl } from "@avazal/agents/services/run-control";
import { RunWakeLive } from "@avazal/agents/services/run-wake";
import { Billing, billingOff } from "@avazal/billing/ports/billing";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import {
  agentRun,
  chatAccount,
  chatConversation,
  chatMembership,
  chatWorkspace,
} from "@avazal/db/schema";
import {
  NativeProgress,
  type SlackDestination,
} from "@avazal/schema/ambient/triggers/native-slack";
import type {
  Trigger,
  TriggerDraft,
} from "@avazal/schema/ambient/triggers/trigger";
import {
  ChatAccountId,
  ChatWorkspaceId,
  ConversationId,
  SlackMemberId,
} from "@avazal/schema/chat/ids";
import { seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq } from "drizzle-orm";
import { Clock, Effect, Layer, Option, Schema, TestClock } from "effect";
import {
  TriggerStore,
  TriggerStoreLive,
} from "../../src/repositories/trigger-store";
import {
  TriggerDispatch,
  TriggerDispatchRuns,
  TriggerTryStored,
} from "../../src/services/dispatch/trigger-dispatch";
import { NativeSlackRunnerLive } from "../../src/services/native/native-runner";
import { TriggerNoticesLive } from "../../src/services/trigger-notices";
import { Triggers, TriggersLive } from "../../src/services/triggers";
import {
  FakeNativeReads,
  FakeSlackLive,
  installSlackFixture,
  PINNED_MODEL,
  SOURCE_MESSAGE,
  SOURCE_TEXT,
  slackMessage,
} from "./native-slack-fake";
import { RecordedDescribeLive } from "./recorded-describer";
import { StoredNoticesLive } from "./stored-notices";

const TestLive = Layer.mergeAll(TriggerDispatchRuns, TriggerTryStored).pipe(
  Layer.provideMerge(TriggersLive.pipe(Layer.provide(RecordedDescribeLive))),
  Layer.provideMerge(TriggerNoticesLive),
  Layer.provideMerge(StoredNoticesLive),
  Layer.provideMerge(
    Layer.succeed(Billing, {
      ...billingOff("tests"),
      entitled: () => Effect.succeed(true),
    })
  ),
  Layer.provideMerge(Layer.mock(RunControl, {})),
  Layer.provideMerge(FakeNativeReads)
);

const persistence = <R, E, I>(layer: Layer.Layer<R, E, I>) =>
  layer.pipe(
    Layer.provideMerge(TriggerStoreLive),
    Layer.provideMerge(RunStoreLive.pipe(Layer.provideMerge(RunWakeLive))),
    Layer.provideMerge(Layer.mock(Connections, {})),
    Layer.provideMerge(CryptoMemoryKmsLive),
    Layer.provideMerge(TestDatabase)
  );

export const NativeOffLive = persistence(TestLive);

export const NativeTestLive = persistence(
  TestLive.pipe(
    Layer.provideMerge(NativeSlackRunnerLive),
    Layer.provideMerge(FakeSlackLive)
  )
);

const INITIAL_TIME = new Date("2026-12-02T10:00:00.000Z");

export const fixtureFor = Effect.fn("NativeSlackTest.fixtureFor")(function* (
  slug: string,
  variant: "message" | "schedule" = "message"
) {
  yield* TestClock.setTime(INITIAL_TIME.getTime());
  const owner = yield* seedOrganization(`native-${slug}`);
  const fake = yield* Effect.sync(() => installSlackFixture(owner));
  const destination = {
    accountId: ChatAccountId.make(`chac_native-${slug}`),
    workspaceId: ChatWorkspaceId.make(`chws_native-${slug}`),
    memberId: SlackMemberId.make("UFAKEOWNER"),
  } satisfies SlackDestination;
  const conversationId = ConversationId.make(`chcv_native-${slug}`);
  const draft: TriggerDraft = {
    name: "Slack checkout alert",
    scope: "personal",
    when:
      variant === "schedule"
        ? {
            _tag: "Schedule",
            days: ["wednesday"],
            at: "09:00",
            reads: [conversationId],
          }
        : {
            _tag: "Message",
            conditions: [
              {
                fieldId: "where",
                op: { _tag: "Is", values: [conversationId] },
              },
            ],
          },
    agent: {
      _tag: "Avazal",
      slack: { destination, recipe: "summarize", requestedModel: PINNED_MODEL },
    },
    routes: [{ _tag: "Me" }],
    prompt: "Summarize the checkout incident.",
  };
  const db = yield* Database;
  const { organizationId, userId } = owner;
  const { accountId, workspaceId, memberId } = destination;
  yield* Effect.promise(async () => {
    await db.insert(chatWorkspace).values({
      id: workspaceId,
      organizationId,
      provider: "slack",
      externalId: "TFAKENATIVE",
      name: Buffer.from("Fixture workspace"),
      status: "live",
      createdAt: INITIAL_TIME,
      updatedAt: INITIAL_TIME,
    });
    await db.insert(chatAccount).values({
      id: accountId,
      organizationId,
      workspaceId,
      userId,
      memberExternalId: memberId,
      status: "active",
      createdAt: INITIAL_TIME,
      updatedAt: INITIAL_TIME,
    });
    await db.insert(chatConversation).values({
      id: conversationId,
      organizationId,
      workspaceId,
      externalId: "CFAKENATIVE",
      kind: "channel",
      shared: "none",
      properties: Buffer.from("{}"),
      syncedAt: INITIAL_TIME,
    });
    await db
      .insert(chatMembership)
      .values({ accountId, conversationId, organizationId });
  });
  const rules = yield* Triggers;
  const dispatch = yield* TriggerDispatch;
  const save = rules.create(owner, draft);
  const store = yield* TriggerStore;
  const fire = (target: Trigger) =>
    store.load(target.id).pipe(
      Effect.flatMap((stored) =>
        dispatch.fire(
          target.id,
          {
            _tag: "Matched",
            conversationId,
            messageId: SOURCE_MESSAGE,
          },
          Option.getOrUndefined(stored)?.revision
        )
      )
    );
  const post = Effect.gen(function* () {
    yield* TestClock.adjust("1 second");
    const sentAt = new Date(yield* Clock.currentTimeMillis);
    fake.message = Option.some(slackMessage(conversationId, sentAt));
    fake.evidence = [
      {
        source: { conversationId, messageId: SOURCE_MESSAGE },
        text: SOURCE_TEXT,
        occurredAt: sentAt,
      },
    ];
    return sentAt;
  });
  return { owner, fake, draft, destination, conversationId, save, fire, post };
});

export const rawRuns = (target: Trigger) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.select().from(agentRun).where(eq(agentRun.triggerId, target.id))
    )
  );

export const runRow = (id: string) =>
  Effect.flatMap(RunStore, (runs) => runs.row(id)).pipe(
    Effect.flatten,
    Effect.orDie
  );

export const progressOf = Schema.decodeUnknownSync(NativeProgress);
