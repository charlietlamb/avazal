import { expect } from "bun:test";
import {
  Connections,
  ConnectionsLive,
} from "@avazal/agents/repositories/connections";
import { RunStore, RunStoreLive } from "@avazal/agents/repositories/run-store";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { RunControlLive } from "@avazal/agents/services/run-control";
import { scheduleRunId } from "@avazal/agents/services/run-ids";
import { Billing, billingOff } from "@avazal/billing/ports/billing";
import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto";
import {
  agentConnection,
  agentRun,
  ambientReceipt,
  chatAccount,
  chatConversation,
  chatConversationMember,
  chatMember,
  chatMembership,
  chatWorkspace,
  member,
  trigger,
  triggerMatch,
  triggerSkip,
} from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type {
  AgentConnectionId,
  AgentRunId,
} from "@avazal/schema/agents/runs/ids";
import { Probability } from "@avazal/schema/ai/probability";
import { AmbientEffect } from "@avazal/schema/ambient/effects";
import { stepKeys } from "@avazal/schema/ambient/step-keys";
import {
  pickOf,
  type Trigger,
  type TriggerDraft,
  type TriggerScope,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { ConversationKind, SharedState } from "@avazal/schema/chat/chat";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { AgentId, type Member } from "@avazal/schema/principal";
import { decodeSlackDelivery } from "@avazal/slack/provider/slack-provider";
import { it } from "@avazal/testing/effect-test";
import { RunReplies } from "@avazal/triggers/runs/run-replies";
import { RunWakeLive } from "@avazal/triggers/runs/run-wake";
import { ANY } from "@avazal/triggers/schema/selection";
import { FetchHttpClient } from "@effect/platform";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  ConfigProvider,
  Duration,
  Effect,
  Either,
  Exit,
  Layer,
  Option,
  Schema,
} from "effect";
import type { FireTrigger } from "../src/domain/jobs";
import {
  matchTrigger,
  type TriggerFacts,
  type TriggerSubject,
} from "../src/domain/triggers/match";
import { AmbientQueue } from "../src/ports/ambient-queue";
import { LabelStoreLive } from "../src/repositories/label-store";
import { ReceiptStoreLive } from "../src/repositories/receipt-store";
import { TriggerBacklogStoreLive } from "../src/repositories/trigger-backlog";
import {
  TriggerStore,
  TriggerStoreLive,
} from "../src/repositories/trigger-store";
import {
  TriggerDispatch,
  TriggerDispatchRuns,
  TriggerMatchesQueued,
} from "../src/services/dispatch/trigger-dispatch";
import { TriggerPausesLive } from "../src/services/dispatch/trigger-pauses";
import { TriggerRunsLive } from "../src/services/dispatch/trigger-runs";
import {
  TriggerTry,
  TriggerTryLive,
} from "../src/services/dispatch/trigger-try";
import { AmbientLabels, AmbientLabelsLive } from "../src/services/labels";
import { TriggerMatches } from "../src/services/trigger-matches";
import {
  TriggerNotices,
  TriggerNoticesLive,
} from "../src/services/trigger-notices";
import { Triggers, TriggersLive } from "../src/services/triggers";
import { label } from "./label-fixture";
import { RecordedDescribeLive } from "./support/recorded-describer";
import { StoredNoticesLive } from "./support/stored-notices";

const SKIP_ID = /^tskp_/;
const SUPPORT = ConversationId.make("chcv_support");
const CHANNEL_FACTS: TriggerFacts = {
  events: ["message"],
  mentioned: [],
  where: [{ id: SUPPORT, label: "support" }],
  from: [],
};
const PRIVATE = ConversationId.make("chcv_private");

const messageIn = (
  id: string,
  rootId: string,
  sentAt = new Date()
): ChatMessage => ({
  conversationId: SUPPORT,
  id: ExternalId.make(id),
  sentAt,
  author: { _tag: "Member", memberId: ExternalId.make("U0ALICE") },
  kind: "message",
  system: null,
  content: plainRichText(`Checkout fails on ${id}`),
  attachments: [],
  thread:
    rootId === id
      ? null
      : {
          rootId: ExternalId.make(rootId),
          replyCount: 0,
          replyMemberIds: [],
          latestReplyAt: null,
          broadcast: false,
          locked: false,
          following: false,
          rootPreview: null,
          replyApps: [],
        },
  files: [],
  reactions: [],
  pinned: false,
  editedAt: null,
  restricted: null,
  deletedAt: null,
});

const messages = new Map<string, ChatMessage>();

const lookups = new Map<string, string[]>();

const lookedUp = (organizationId: string, what: string) =>
  lookups.set(organizationId, [...(lookups.get(organizationId) ?? []), what]);

const readFailures = new Set<string>();

const FakeReads = Layer.mock(ChatReads, {
  replies: (session, conversationId, rootId) =>
    Effect.sync(() => {
      if (readFailures.delete(session.organizationId)) {
        throw new Error("chat reads unavailable");
      }
      lookedUp(session.organizationId, "thread");
      const thread = [...messages.values()].filter(
        (message) => message.id === rootId || message.thread?.rootId === rootId
      );
      const [root, ...replies] = thread;
      return conversationId === PRIVATE || root === undefined
        ? Option.none()
        : Option.some<ThreadPage>({ root, replies, members: [] });
    }),
});

const unentitled = new Set<string>();
const entitledUsers = new Map<string, string>();
const billingEntities = new Map<string, string | undefined>();

const FakeBilling = Layer.succeed(
  Billing,
  Billing.of({
    ...billingOff("tests"),
    entitled: ({ id, entityId }, entitlement) =>
      Effect.sync(() => {
        lookedUp(id, "entitlement");
        billingEntities.set(id, entityId);
        return (
          !(entitlement === "triggers" && unentitled.has(id)) ||
          (entityId !== undefined && entitledUsers.get(id) === entityId)
        );
      }),
  })
);

const CountedKeys = Layer.effect(
  Connections,
  Effect.map(Connections, (keys) =>
    Connections.of({
      ...keys,
      list: (owner) =>
        Effect.suspend(() => {
          lookedUp(owner.organizationId, "keys");
          return keys.list(owner);
        }),
    })
  )
).pipe(Layer.provide(ConnectionsLive));

const decodeEffect = Schema.decodeUnknownSync(AmbientEffect);

const noticesOf = (target: Trigger) =>
  Effect.map(
    Effect.flatMap(Database, (db) =>
      Effect.promise(() =>
        db
          .select()
          .from(ambientReceipt)
          .where(sql`${ambientReceipt.effect}->>'triggerId' = ${target.id}`)
          .orderBy(asc(ambientReceipt.createdAt))
      )
    ),
    (rows) =>
      rows.flatMap((row) => {
        const effect = decodeEffect(row.effect);
        return effect._tag === "Notify"
          ? [
              {
                template: effect.template,
                reason: effect.pauseReason,
                who: effect.who,
                subject: effect.subject,
                recipientId: row.recipientId,
                stepKey: row.stepKey,
              },
            ]
          : [];
      })
  );

type PauseNotice = Effect.Effect.Success<ReturnType<typeof noticesOf>>[number];

const noticeOf = (
  admin: Member,
  target: Trigger,
  paused: NonNullable<Trigger["paused"]>
): PauseNotice => ({
  template: "trigger_paused",
  reason: paused.reason,
  who: admin.memberId,
  subject: { _tag: "ChatMember", member: `U${admin.organizationId}` },
  recipientId: admin.userId,
  stepKey: stepKeys.triggerPaused(target.id, paused.since),
});

const turnOnOf = (admin: Member, target: Trigger): PauseNotice => ({
  template: "trigger_turn_on",
  reason: undefined,
  who: admin.memberId,
  subject: { _tag: "ChatMember", member: `U${admin.organizationId}` },
  recipientId: admin.userId,
  stepKey: expect.stringMatching(
    new RegExp(`^trigger:${target.id}:turn_on:\\d+$`)
  ),
});

const seedChatAccount = (owner: Member) =>
  exec(async (db) => {
    const at = new Date();
    await db.insert(chatWorkspace).values({
      id: `cws_${owner.organizationId}`,
      organizationId: owner.organizationId,
      provider: "slack",
      externalId: `T${owner.organizationId}`,
      name: Buffer.from("Acme"),
      status: "live",
      createdAt: at,
      updatedAt: at,
    });
    await db.insert(chatAccount).values({
      id: `cacc_${owner.organizationId}`,
      organizationId: owner.organizationId,
      workspaceId: `cws_${owner.organizationId}`,
      userId: owner.userId,
      memberExternalId: `U${owner.organizationId}`,
      status: "active",
      createdAt: at,
      updatedAt: at,
    });
  });

const queued: FireTrigger[] = [];

const RecordedFires = Layer.succeed(
  AmbientQueue,
  AmbientQueue.of({
    enqueue: (jobs) =>
      Effect.sync(() => {
        queued.push(
          ...jobs.flatMap((job) => (job._tag === "FireTrigger" ? [job] : []))
        );
      }),
  })
);

const DispatchTestLive = Layer.mergeAll(
  TriggerMatchesQueued.pipe(Layer.provide(RecordedFires)),
  TriggerDispatchRuns,
  TriggerTryLive.pipe(
    Layer.provide(TriggerRunsLive),
    Layer.provide(TriggerPausesLive)
  ),
  AmbientLabelsLive.pipe(
    Layer.provide(Layer.merge(LabelStoreLive, TriggerBacklogStoreLive))
  )
).pipe(
  Layer.provideMerge(TriggersLive.pipe(Layer.provide(RecordedDescribeLive))),
  Layer.provideMerge(FakeBilling),
  Layer.provideMerge(TriggerNoticesLive),
  Layer.provideMerge(StoredNoticesLive),
  Layer.provideMerge(ReceiptStoreLive),
  Layer.provideMerge(TriggerStoreLive),
  Layer.provideMerge(RunControlLive),
  Layer.provideMerge(FakeReads),
  Layer.provideMerge(
    Layer.succeed(RunReplies, {
      ask: () => Effect.void,
      refresh: () => Effect.void,
    })
  ),
  Layer.provideMerge(RunStoreLive.pipe(Layer.provideMerge(RunWakeLive))),
  Layer.provideMerge(CountedKeys),
  Layer.provide(HarnessesLive),
  Layer.provide(FetchHttpClient.layer),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase),
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromMap(
        new Map([
          ["AGENTS_SCRIPTED_HARNESS", "true"],
          ["TRIGGER_DAILY_RUNS", "3"],
        ])
      ).pipe(ConfigProvider.orElse(ConfigProvider.fromEnv))
    )
  )
);

const setup = (
  slug: string,
  scope: TriggerScope = "team",
  chat: "chat" | "no chat" = "chat"
) =>
  Effect.gen(function* () {
    const admin = yield* seedOrganization(slug);
    if (chat === "chat") {
      yield* seedChatAccount(admin);
    }
    const key = yield* Effect.flatMap(Connections, (keys) =>
      keys.connect(admin, {
        _tag: "PasteKey",
        key: "fake_secret_value_123",
        shared: true,
      })
    );
    const created = yield* Effect.flatMap(Triggers, (triggers) =>
      triggers.create(admin, bugDraft(key.id, scope))
    );
    return { admin, key: key.id, trigger: created };
  });

const bugDraft = (
  key: AgentConnectionId,
  scope: TriggerScope = "team"
): TriggerDraft => ({
  name: "Support bugs",
  scope,
  when: whenOf({
    _tag: "Message",
    events: ANY,
    conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
  }),
  agent: { _tag: "Connected", connectionId: key, targetId: "demo" },
  prompt: "Find the cause and open a draft PR.",
});

const post = (id: string, rootId = id, sentAt?: Date) => {
  const message = messageIn(id, rootId, sentAt);
  messages.set(id, message);
  return message;
};

const deliver = Effect.gen(function* () {
  const dispatch = yield* TriggerDispatch;
  const failed: FireTrigger[] = [];
  for (const job of queued.splice(0)) {
    const exit = yield* Effect.exit(dispatch.fire(job.triggerId, job.fired));
    if (Exit.isFailure(exit)) {
      failed.push(job);
    }
  }
  queued.push(...failed);
  return failed.length;
});

const match = (
  target: Trigger,
  message: ChatMessage,
  conversationId = SUPPORT
) =>
  Effect.flatMap(TriggerMatches, (matches) =>
    matches.onMatch({
      trigger: target,
      conversationId,
      messageId: message.id,
      threadId: message.thread?.rootId,
    })
  ).pipe(Effect.zipRight(deliver));

const runsOf = (target: Trigger) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.select().from(agentRun).where(eq(agentRun.triggerId, target.id))
    )
  );

const viewsOf = (owner: Member, target: Trigger) =>
  Effect.flatMap(RunStore, (runs) =>
    runs.listForTriggers(owner.organizationId, [target.id])
  );

const followUpsOf = (owner: Member, runId: string) =>
  Effect.map(
    Effect.flatMap(RunStore, (runs) =>
      runs.events(owner.organizationId, runId, 0)
    ),
    (envelopes) =>
      envelopes.flatMap(({ event }) =>
        event._tag === "UserMessage" && event.delivery !== undefined
          ? [event.text]
          : []
      )
  );

const skipsOf = (owner: Member) =>
  Effect.flatMap(Triggers, (triggers) => triggers.skips(owner));

const skipReasonsOf = (target: Trigger) =>
  Effect.map(
    Effect.flatMap(Database, (db) =>
      Effect.promise(() =>
        db
          .select({ reason: triggerSkip.reason })
          .from(triggerSkip)
          .where(eq(triggerSkip.triggerId, target.id))
          .orderBy(asc(triggerSkip.at))
      )
    ),
    (rows) => rows.map(({ reason }) => reason)
  );

const stored = (target: Trigger) =>
  Effect.flatMap(TriggerStore, (store) =>
    Effect.map(store.load(target.id), Option.getOrThrow)
  );

const pauseOf = (target: Trigger) =>
  Effect.map(stored(target), ({ trigger: loaded }) => loaded.paused);

const pausedOf = (target: Trigger) =>
  Effect.flatMap(pauseOf(target), (paused) =>
    paused === null
      ? Effect.die("the trigger isn't paused")
      : Effect.succeed(paused)
  );

const breakKey = (id: AgentConnectionId) =>
  Effect.flatMap(Connections, (keys) => keys.mark(id, "broken"));

const exec = (run: (db: typeof Database.Service) => Promise<unknown>) =>
  Effect.flatMap(Database, (db) => Effect.promise(() => run(db)));

const demote = (owner: Member) =>
  seedMember(owner.organizationId, `${owner.userId}_heir`, "owner").pipe(
    Effect.zipRight(
      exec((db) =>
        db
          .update(member)
          .set({ role: "member" })
          .where(
            and(
              eq(member.organizationId, owner.organizationId),
              eq(member.userId, owner.userId)
            )
          )
      )
    )
  );

const SLOT = new Date("2026-11-30T09:00:00Z");

const nextDay = (slot: Date) =>
  new Date(slot.getTime() + Duration.toMillis(Duration.days(1)));

const scheduled = (slug: string) =>
  Effect.gen(function* () {
    const admin = yield* seedOrganization(slug);
    yield* seedChatAccount(admin);
    const key = yield* Effect.flatMap(Connections, (keys) =>
      keys.connect(admin, {
        _tag: "PasteKey",
        key: "fake_secret_value_123",
        shared: true,
      })
    );
    const created = yield* Effect.flatMap(Triggers, (triggers) =>
      triggers.create(admin, {
        name: "Morning digest",
        scope: "team",
        when: whenOf({
          _tag: "Schedule",
          days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
          at: "09:00",
          reads: [],
        }),
        agent: { _tag: "Connected", connectionId: key.id, targetId: "demo" },
        prompt: "Summarise what I missed.",
        routes: [],
      })
    );
    return { admin, trigger: created };
  });

interface Seat {
  readonly guest?: boolean;
  readonly id: string;
}

const seatIn = (owner: Member, id: ConversationId, seats: readonly Seat[]) =>
  exec(async (db) => {
    const at = new Date();
    const workspaceId = `cws_${owner.organizationId}`;
    await db
      .insert(chatMember)
      .values(
        seats.map((seat) => ({
          workspaceId,
          externalId: seat.id,
          organizationId: owner.organizationId,
          kind: "person",
          name: Buffer.from(seat.id),
          fields: Buffer.from("[]"),
          isGuest: seat.guest ?? false,
          syncedAt: at,
        }))
      )
      .onConflictDoNothing();
    await db.insert(chatConversationMember).values(
      seats.map((seat) => ({
        conversationId: id,
        memberExternalId: seat.id,
        organizationId: owner.organizationId,
        workspaceId,
      }))
    );
  });

const seedPlace = (
  owner: Member,
  id: ConversationId,
  kind: ConversationKind,
  shared: SharedState,
  seats: readonly Seat[]
) =>
  Effect.zipRight(
    exec((db) =>
      db.insert(chatConversation).values({
        id,
        organizationId: owner.organizationId,
        workspaceId: `cws_${owner.organizationId}`,
        externalId: id,
        kind,
        shared,
        properties: Buffer.from("{}"),
        syncedAt: new Date(),
      })
    ),
    seatIn(owner, id, seats)
  );

const routed = (slug: string) =>
  Effect.gen(function* () {
    const admin = yield* seedOrganization(slug);
    yield* seedChatAccount(admin);
    const key = yield* Effect.flatMap(Connections, (keys) =>
      keys.connect(admin, {
        _tag: "PasteKey",
        key: "fake_secret_value_123",
        shared: true,
      })
    );
    const places = {
      support: ConversationId.make(`chcv_${slug}_support`),
      eng: ConversationId.make(`chcv_${slug}_eng`),
    };
    const team = [{ id: `U${slug}A` }, { id: `U${slug}B` }];
    yield* seedPlace(admin, places.support, "channel", "external", [
      ...team,
      { id: `U${slug}G`, guest: true },
    ]);
    yield* seedPlace(admin, places.eng, "private", "none", team);
    yield* exec((db) =>
      db.insert(chatMembership).values(
        Object.values(places).map((conversationId) => ({
          accountId: `cacc_${admin.organizationId}`,
          conversationId,
          organizationId: admin.organizationId,
        }))
      )
    );
    return { admin, key: key.id, places };
  });

const routedTrigger = (
  admin: Member,
  key: AgentConnectionId,
  routes: Trigger["routes"],
  sensitivity?: Trigger["sensitivity"]
) =>
  Effect.flatMap(Triggers, (triggers) =>
    triggers.create(admin, {
      name: "Support bugs",
      scope: "team",
      when: whenOf({
        _tag: "Message",
        events: ANY,
        conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
      }),
      agent: { _tag: "Connected", connectionId: key, targetId: "demo" },
      prompt: "Find the cause and open a draft PR.",
      routes,
      ...(sensitivity === undefined ? {} : { sensitivity }),
    })
  );

const judged = (
  admin: Member,
  conversationId: ConversationId,
  id: string,
  bug: number
) =>
  Effect.gen(function* () {
    post(id);
    const labels = yield* AmbientLabels;
    const facts: TriggerFacts = {
      events: ["message"],
      mentioned: [],
      where: [{ id: conversationId, label: "support" }],
      from: [],
    };
    yield* labels.record({
      organizationId: admin.organizationId,
      label: label({
        message: { source: "chat", conversationId, id },
        type: bug >= 0.6 ? "bug" : "other",
      }),
      threadId: null,
      answers: { messageType: { bug: Probability.make(bug) }, about: {} },
      candidates: yield* labels.candidates(admin.organizationId, facts),
      facts,
    });
    yield* deliver;
  });

const due = (target: Trigger, slot: Date) =>
  Effect.flatMap(TriggerDispatch, (dispatch) =>
    dispatch.fire(target.id, { _tag: "Due", slot })
  );

const setRuns = (target: Trigger, set: Partial<typeof agentRun.$inferInsert>) =>
  exec((db) =>
    db.update(agentRun).set(set).where(eq(agentRun.triggerId, target.id))
  );

it.live(DispatchTestLive)("trigger dispatch", (it) => {
  it.effect(
    "a match starts one read-only run carrying the trigger and its message",
    () =>
      Effect.gen(function* () {
        const { admin, trigger: target } = yield* setup("dsp-start");
        yield* match(target, post("dsp-start-1"));
        const [run, ...rest] = yield* runsOf(target);
        expect(rest).toEqual([]);
        expect(run).toMatchObject({
          triggerId: target.id,
          requesterUserId: admin.userId,
          bound: false,
          state: expect.any(String),
        });
        expect((yield* stored(target)).trigger.lastRunAt).toBeInstanceOf(Date);
      })
  );

  it.effect(
    "an ok or a lone emoji starts no run and is recorded as a trivial skip",
    () =>
      Effect.gen(function* () {
        const { trigger: target } = yield* setup("dsp-trivial");
        for (const [id, text] of [
          ["dsp-trivial-ok", "ok"],
          ["dsp-trivial-emoji", "👍"],
        ]) {
          const message = { ...post(id), content: plainRichText(text) };
          messages.set(id, message);
          yield* match(target, message);
        }
        expect(yield* runsOf(target)).toEqual([]);
        expect(yield* skipReasonsOf(target)).toEqual(["trivial", "trivial"]);
        yield* match(target, post("dsp-trivial-real"));
        expect(yield* runsOf(target)).toHaveLength(1);
      })
  );

  it.effect("a reply while the thread's run works reaches that run, once", () =>
    Effect.gen(function* () {
      const { admin, trigger: target } = yield* setup("dsp-thread");
      const root = post("dsp-thread-root");
      const reply = post("dsp-thread-reply", "dsp-thread-root");
      yield* match(target, root);
      yield* match(target, reply);
      yield* match(target, reply);
      const [run, ...rest] = yield* runsOf(target);
      expect(rest).toEqual([]);
      expect(yield* followUpsOf(admin, run?.id ?? "")).toEqual([
        expect.stringContaining("Checkout fails on dsp-thread-reply"),
      ]);
      expect(yield* skipReasonsOf(target)).toEqual([]);
    })
  );

  it.effect(
    "a reply after the thread's run finished starts a new run, once per message",
    () =>
      Effect.gen(function* () {
        const { trigger: target } = yield* setup("dsp-thread-done");
        yield* match(target, post("dsp-thread-done-root"));
        yield* setRuns(target, { state: "done" });
        const reply = post("dsp-thread-done-reply", "dsp-thread-done-root");
        yield* match(target, reply);
        yield* match(target, reply);
        expect(yield* runsOf(target)).toHaveLength(2);
        expect(yield* skipReasonsOf(target)).toEqual([]);
      })
  );

  it.effect("a reply its thread's run can't take is recorded as a skip", () =>
    Effect.gen(function* () {
      const { trigger: target } = yield* setup("dsp-thread-gone");
      yield* match(target, post("dsp-thread-gone-root"));
      yield* setRuns(target, { externalId: null });
      yield* match(
        target,
        post("dsp-thread-gone-reply", "dsp-thread-gone-root")
      );
      expect(yield* runsOf(target)).toHaveLength(1);
      expect(yield* skipReasonsOf(target)).toEqual(["overlap"]);
    })
  );

  it.effect(
    "TP-01, TP-12: the daily cap pauses until midnight and tells the owner once",
    () =>
      Effect.gen(function* () {
        const { admin, trigger: target } = yield* setup("dsp-cap");
        for (const index of [1, 2, 3, 4, 5, 6]) {
          yield* match(target, post(`dsp-cap-${index}`));
        }
        expect(yield* runsOf(target)).toHaveLength(3);
        const paused = yield* pausedOf(target);
        expect(paused.reason).toBe("daily_limit");
        expect(paused.until?.getTime()).toBeGreaterThan(Date.now());
        yield* match(target, post("dsp-cap-7"));
        expect((yield* pauseOf(target))?.since).toEqual(paused.since);
        expect(yield* runsOf(target)).toHaveLength(3);
        expect(yield* noticesOf(target)).toEqual([
          noticeOf(admin, target, paused),
        ]);
      })
  );

  it.effect(
    "a pause without an owner chat account is logged and sends no notice",
    () =>
      Effect.gen(function* () {
        const { key, trigger: target } = yield* setup(
          "dsp-nochat",
          "team",
          "no chat"
        );
        yield* breakKey(key);
        yield* match(target, post("dsp-nochat-1"));
        expect((yield* pausedOf(target)).reason).toBe("key_broken");
        expect(yield* noticesOf(target)).toEqual([]);
      })
  );

  it.effect("never runs on a message from before the trigger was on", () =>
    Effect.gen(function* () {
      const { trigger: target } = yield* setup("dsp-old");
      yield* match(target, post("dsp-old-1", "dsp-old-1", new Date(0)));
      expect(yield* runsOf(target)).toEqual([]);
    })
  );

  it.effect("a disabled trigger never dispatches", () =>
    Effect.gen(function* () {
      const { admin, trigger: target } = yield* setup("dsp-off");
      yield* Effect.flatMap(Triggers, (triggers) =>
        triggers.toggle(admin, target.id, false)
      );
      yield* match(target, post("dsp-off-1"));
      expect(yield* runsOf(target)).toEqual([]);
    })
  );

  it.effect(
    "an off or paused trigger is refused before any thread, key or entitlement read",
    () =>
      Effect.gen(function* () {
        const off = yield* setup("dsp-off-reads");
        const paused = yield* setup("dsp-paused-reads");
        yield* Effect.flatMap(Triggers, (triggers) =>
          triggers.toggle(off.admin, off.trigger.id, false)
        );
        yield* exec((db) =>
          db
            .update(trigger)
            .set({
              pausedReason: "daily_limit",
              pausedUntil: nextDay(new Date()),
            })
            .where(eq(trigger.id, paused.trigger.id))
        );
        expect(yield* pauseOf(paused.trigger)).not.toBeNull();
        const dispatch = yield* TriggerDispatch;
        for (const { admin, trigger: target } of [off, paused]) {
          lookups.delete(admin.organizationId);
          yield* match(target, post(`${admin.organizationId}-reads`));
          yield* dispatch.fire(target.id, { _tag: "Due", slot: SLOT });
          expect(lookups.get(admin.organizationId) ?? []).toEqual([]);
          expect(yield* runsOf(target)).toEqual([]);
        }
      })
  );

  it.effect(
    "LG-02: a row stored before 0107 is read back as a message trigger and runs on a match",
    () =>
      Effect.gen(function* () {
        const { admin, trigger: target } = yield* setup("dsp-legacy");
        yield* exec((db) =>
          db
            .update(trigger)
            .set({
              sources: sql`default`,
              routes: sql`default`,
              schedule: null,
              nextRunAt: null,
              leaseUntil: null,
              agentKind: null,
            })
            .where(eq(trigger.id, target.id))
        );
        const labels = yield* AmbientLabels;
        const candidates = yield* labels.candidates(
          admin.organizationId,
          CHANNEL_FACTS
        );
        expect(candidates.triggers).toEqual([
          {
            ...target,
            when: whenOf({
              _tag: "Message",
              events: ANY,
              conditions: [
                { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
              ],
            }),
            routes: [{ _tag: "Thread", mode: "draft" }],
          },
        ]);
        const labelled = (id: string, type: "bug" | "other") =>
          labels.record({
            organizationId: admin.organizationId,
            label: label({
              message: { source: "chat", conversationId: SUPPORT, id },
              type,
            }),
            threadId: null,
            candidates,
            facts: CHANNEL_FACTS,
          });
        const other = post("dsp-legacy-other");
        expect(yield* labelled(other.id, "other")).toEqual([]);
        expect(yield* runsOf(target)).toEqual([]);
        const bug = post("dsp-legacy-bug");
        const matched = yield* labelled(bug.id, "bug");
        expect(matched.map(({ id }) => id)).toEqual([target.id]);
        const fired = yield* Effect.flatMap(Database, (db) =>
          Effect.promise(() =>
            db
              .select({
                sensitivity: triggerMatch.sensitivity,
                typeP: triggerMatch.typeP,
                aboutP: triggerMatch.aboutP,
              })
              .from(triggerMatch)
              .where(eq(triggerMatch.triggerId, target.id))
          )
        );
        expect(fired).toEqual([
          { sensitivity: "standard", typeP: expect.closeTo(0.9), aboutP: null },
        ]);
        yield* deliver;
        const [run, ...rest] = yield* runsOf(target);
        expect(rest).toEqual([]);
        expect(run).toMatchObject({
          triggerId: target.id,
          requesterUserId: admin.userId,
          bound: false,
        });
      })
  );

  it.effect(
    "B5: a labelled match only enqueues its fire, and a failed fire is retried once into one run",
    () =>
      Effect.gen(function* () {
        const { admin, trigger: target } = yield* setup("dsp-retry");
        const labels = yield* AmbientLabels;
        const candidates = yield* labels.candidates(
          admin.organizationId,
          CHANNEL_FACTS
        );
        const bug = post("dsp-retry-bug");
        const labelled = labels.record({
          organizationId: admin.organizationId,
          label: label({
            message: { source: "chat", conversationId: SUPPORT, id: bug.id },
            type: "bug",
          }),
          threadId: null,
          candidates,
          facts: CHANNEL_FACTS,
        });
        readFailures.add(admin.organizationId);
        const matched = yield* labelled;
        expect(matched.map(({ id }) => id)).toEqual([target.id]);
        expect(queued).toHaveLength(1);
        expect(yield* runsOf(target)).toEqual([]);
        expect(yield* deliver).toBe(1);
        expect(yield* runsOf(target)).toEqual([]);
        expect(yield* deliver).toBe(0);
        expect(queued).toEqual([]);
        expect(yield* labelled).toEqual([]);
        expect(queued).toEqual([]);
        expect(yield* runsOf(target)).toHaveLength(1);
      })
  );

  it.effect(
    "TP-02, TP-03, TP-13: a broken key pauses once, resuming clears it, and the next break notifies again",
    () =>
      Effect.gen(function* () {
        const { admin, key, trigger: target } = yield* setup("dsp-key");
        yield* breakKey(key);
        yield* match(target, post("dsp-key-1"));
        const first = yield* pausedOf(target);
        expect(first).toMatchObject({ reason: "key_broken", until: null });
        yield* match(target, post("dsp-key-2"));
        expect((yield* pauseOf(target))?.since).toEqual(first.since);
        expect(yield* runsOf(target)).toEqual([]);
        yield* Effect.flatMap(Connections, (keys) => keys.mark(key, "ok"));
        yield* Effect.flatMap(Triggers, (triggers) =>
          triggers.toggle(admin, target.id, true)
        );
        expect(yield* pauseOf(target)).toBeNull();
        yield* breakKey(key);
        yield* Effect.sleep("5 millis");
        yield* match(target, post("dsp-key-3"));
        const second = yield* pausedOf(target);
        expect(second.reason).toBe("key_broken");
        expect(second.since.getTime()).toBeGreaterThan(first.since.getTime());
        expect(yield* noticesOf(target)).toEqual([
          noticeOf(admin, target, first),
          noticeOf(admin, target, second),
        ]);
      })
  );

  it.effect(
    "a user trigger grant reaches candidate matching and run admission",
    () =>
      Effect.gen(function* () {
        const { admin, trigger: target } = yield* setup("dsp-user-grant");
        unentitled.add(admin.organizationId);
        entitledUsers.set(admin.organizationId, admin.userId);
        const bob = yield* seedMember(admin.organizationId, "dsp-user-bob");
        const denied = yield* Effect.flatMap(TriggerStore, (store) =>
          store.insert(bob, {
            name: "Bob's trigger",
            scope: "personal",
            when: target.when,
            agent: { _tag: "Avazal" },
            prompt: target.prompt,
            routes: [],
          })
        );
        const labels = yield* AmbientLabels;
        expect(
          (yield* labels.candidates(
            admin.organizationId,
            CHANNEL_FACTS
          )).triggers.map(({ id }) => id)
        ).toContain(target.id);
        expect(
          (yield* labels.candidates(
            admin.organizationId,
            CHANNEL_FACTS
          )).triggers.map(({ id }) => id)
        ).not.toContain(denied.id);
        expect(
          (yield* labels.candidates(
            admin.organizationId,
            CHANNEL_FACTS,
            bob.userId
          )).triggers
        ).toEqual([]);
        yield* match(denied, post("dsp-user-denied-1"));
        expect(yield* runsOf(denied)).toEqual([]);
        expect(billingEntities.get(admin.organizationId)).toBe(bob.userId);
        yield* match(target, post("dsp-user-grant-1"));
        expect(yield* runsOf(target)).toHaveLength(1);
        expect(billingEntities.get(admin.organizationId)).toBe(admin.userId);
      })
  );

  it.effect("FF: an org without triggers never runs and is never paused", () =>
    Effect.gen(function* () {
      const { admin, key, trigger: target } = yield* setup("dsp-feature");
      unentitled.add(admin.organizationId);
      yield* breakKey(key);
      yield* match(target, post("dsp-feature-1"));
      unentitled.delete(admin.organizationId);
      expect(yield* runsOf(target)).toEqual([]);
      expect(yield* pauseOf(target)).toBeNull();
      expect(yield* noticesOf(target)).toEqual([]);
    })
  );

  it.effect(
    "FF: Jev is asked no about topics for an org without triggers",
    () =>
      Effect.gen(function* () {
        const topicsFor = (slug: string, entitled: boolean) =>
          Effect.gen(function* () {
            const { admin, key } = yield* setup(slug);
            yield* Effect.flatMap(Triggers, (triggers) =>
              triggers.create(admin, {
                name: "Checkout",
                scope: "team",
                when: whenOf({
                  _tag: "Message",
                  events: ANY,
                  conditions: [
                    {
                      fieldId: "about",
                      op: { _tag: "Contains", text: "checkout" },
                    },
                  ],
                }),
                agent: {
                  _tag: "Connected",
                  connectionId: key,
                  targetId: "demo",
                },
                prompt: "Look into it.",
              })
            );
            if (!entitled) {
              unentitled.add(admin.organizationId);
            }
            const found = yield* Effect.flatMap(AmbientLabels, (labels) =>
              labels.candidates(admin.organizationId, CHANNEL_FACTS)
            );
            unentitled.delete(admin.organizationId);
            return found.topics;
          });
        expect(yield* topicsFor("dsp-about-on", true)).toEqual(["checkout"]);
        expect(yield* topicsFor("dsp-about-off", false)).toEqual([]);
      })
  );

  it.effect("TP-07: once the owner leaves the org the trigger is off", () =>
    Effect.gen(function* () {
      const { admin, trigger: target } = yield* setup("dsp-left");
      yield* exec((db) =>
        db
          .delete(member)
          .where(
            and(
              eq(member.organizationId, admin.organizationId),
              eq(member.userId, admin.userId)
            )
          )
      );
      yield* match(target, post("dsp-left-1"));
      expect(yield* runsOf(target)).toEqual([]);
      expect(yield* noticesOf(target)).toEqual([]);
    })
  );

  it.effect(
    "CC-04: a fire uses the stored row, not the one it was queued with",
    () =>
      Effect.gen(function* () {
        const { admin, trigger: queued } = yield* setup("dsp-edited");
        const fresh = yield* Effect.flatMap(Connections, (keys) =>
          keys.connect(admin, {
            _tag: "PasteKey",
            key: "fake_secret_value_456",
            shared: true,
          })
        );
        yield* Effect.flatMap(Triggers, (triggers) =>
          triggers.reconnect(admin, queued.id, {
            connectionId: fresh.id,
            targetId: "demo",
          })
        );
        yield* match(queued, post("dsp-edited-1"));
        const [run, ...rest] = yield* runsOf(queued);
        expect(rest).toEqual([]);
        expect(run?.connectionId).toBe(fresh.id);
      })
  );

  it.effect(
    "CC-05: a trigger removed while its fire is queued starts no run",
    () =>
      Effect.gen(function* () {
        const { admin, trigger: queued } = yield* setup("dsp-removed");
        yield* Effect.flatMap(Triggers, (triggers) =>
          triggers.remove(admin, queued.id)
        );
        yield* match(queued, post("dsp-removed-1"));
        expect(yield* runsOf(queued)).toEqual([]);
      })
  );

  it.effect("a team trigger whose key is unshared later pauses", () =>
    Effect.gen(function* () {
      const { key, trigger: target } = yield* setup("dsp-unshared");
      yield* exec((db) =>
        db
          .update(agentConnection)
          .set({ shared: false })
          .where(eq(agentConnection.id, key))
      );
      yield* match(target, post("dsp-unshared-1"));
      expect((yield* pauseOf(target))?.reason).toBe("key_broken");
      expect(yield* runsOf(target)).toEqual([]);
    })
  );

  it.effect("no run when the owner can't read the conversation", () =>
    Effect.gen(function* () {
      const { trigger: target } = yield* setup("dsp-private");
      yield* match(target, post("dsp-private-1"), PRIVATE);
      expect(yield* runsOf(target)).toEqual([]);
    })
  );

  it.effect(
    "TP-09: a team trigger stops once its owner is no longer an admin",
    () =>
      Effect.gen(function* () {
        const { admin, trigger: target } = yield* setup("dsp-demoted");
        yield* demote(admin);
        yield* match(target, post("dsp-demoted-1"));
        expect(yield* runsOf(target)).toEqual([]);
      })
  );

  it.effect(
    "Reconnect moves a key-broken trigger onto a valid key and clears the pause",
    () =>
      Effect.gen(function* () {
        const { admin, key, trigger: target } = yield* setup("dsp-reconnect");
        const keys = yield* Connections;
        const triggers = yield* Triggers;
        yield* breakKey(key);
        yield* match(target, post("dsp-reconnect-1"));
        expect((yield* pauseOf(target))?.reason).toBe("key_broken");

        const unshared = yield* keys.connect(admin, {
          _tag: "PasteKey",
          key: "fake_secret_value_456",
          shared: false,
        });
        const refused = yield* Effect.flip(
          triggers.reconnect(admin, target.id, {
            connectionId: unshared.id,
            targetId: "demo",
          })
        );
        expect(refused._tag).toBe("SharedKeyRequired");

        const fresh = yield* keys.connect(admin, {
          _tag: "PasteKey",
          key: "fake_secret_value_789",
          shared: true,
        });
        const outsider = yield* seedMember(
          admin.organizationId,
          "dsp-reconnect-b"
        );
        const forbidden = yield* Effect.flip(
          triggers.reconnect(outsider, target.id, {
            connectionId: fresh.id,
            targetId: "demo",
          })
        );
        expect(forbidden._tag).toBe("Forbidden");
        expect((yield* pauseOf(target))?.reason).toBe("key_broken");

        const moved = yield* triggers.reconnect(admin, target.id, {
          connectionId: fresh.id,
          targetId: "demo",
        });
        expect(moved.paused).toBeNull();
        expect(pickOf(moved.agent)?.connectionId).toBe(fresh.id);
        yield* match(moved, post("dsp-reconnect-2"));
        expect(yield* runsOf(target)).toHaveLength(1);
      })
  );

  it.effect(
    "a Slack webhook message that matches an enabled trigger starts exactly one run",
    () =>
      Effect.gen(function* () {
        const { admin, trigger: target } = yield* setup("dsp-webhook");
        const ts = `${Math.floor(Date.now() / 1000) + 1}.000100`;
        const body = JSON.stringify({
          type: "event_callback",
          team_id: "T0WEBHOOK",
          event_id: "Ev0WEBHOOK",
          event_time: Number.parseInt(ts, 10),
          authorizations: [],
          event: {
            type: "message",
            channel: "C0SUPPORT",
            channel_type: "channel",
            user: "U0ALICE",
            ts,
            event_ts: ts,
            text: "Checkout fails for EU cards",
            team: "T0WEBHOOK",
          },
        });
        const delivery = yield* decodeSlackDelivery(body);
        const upsert = delivery.changes.find(
          (change) => change._tag === "MessageUpserted"
        );
        if (upsert?._tag !== "MessageUpserted") {
          return yield* Effect.die("the fixture decoded to no message");
        }
        const message: ChatMessage = {
          ...messageIn(upsert.message.id, upsert.message.id),
          ...upsert.message,
          conversationId: SUPPORT,
          thread: null,
        };
        messages.set(message.id, message);

        const enabled = yield* Effect.flatMap(TriggerStore, (store) =>
          store.enabledFor(admin.organizationId, "message")
        );
        const subject: TriggerSubject & TriggerFacts = {
          events: ["message"],
          mentioned: [],
          type: [{ id: "bug", label: "Bug" }],
          priority: [],
          about: [],
          where: [{ id: SUPPORT, label: "support" }],
          from: [{ id: "member:U0ALICE", label: "Alice" }],
        };
        const matched = enabled.filter((found) => matchTrigger(found, subject));
        expect(matched.map(({ id }) => id)).toEqual([target.id]);
        for (const found of [...matched, ...matched]) {
          yield* match(found, message);
        }

        const [run, ...rest] = yield* runsOf(target);
        expect(rest).toEqual([]);
        expect(run?.triggerId).toBe(target.id);
      })
  );

  it.effect("a personal trigger runs on its owner's own key", () =>
    Effect.gen(function* () {
      const admin = yield* seedOrganization("dsp-personal");
      const person: Member = yield* seedMember(
        admin.organizationId,
        "dsp-personal-b"
      );
      const key = yield* Effect.flatMap(Connections, (keys) =>
        keys.connect(person, {
          _tag: "PasteKey",
          key: "fake_secret_value_123",
          shared: false,
        })
      );
      const created = yield* Effect.flatMap(Triggers, (triggers) =>
        triggers.create(person, {
          name: "Mine",
          scope: "personal",
          when: whenOf({
            _tag: "Message",
            events: ANY,
            conditions: [
              { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
            ],
          }),
          agent: {
            _tag: "Connected",
            connectionId: key.id,
            targetId: "demo",
          },
          prompt: "Look into it.",
        })
      );
      yield* match(created, post("dsp-personal-1"));
      expect(yield* runsOf(created)).toHaveLength(1);
      const [row] = yield* exec((db) =>
        db.select().from(trigger).where(eq(trigger.id, created.id))
      ).pipe(Effect.map((rows) => rows as (typeof trigger.$inferSelect)[]));
      expect(row?.pausedReason).toBeNull();
    })
  );

  it.effect("SC-20: two matches on different threads both start", () =>
    Effect.gen(function* () {
      const { trigger: target } = yield* setup("dsp-two-threads");
      yield* match(target, post("dsp-two-threads-a"));
      yield* match(target, post("dsp-two-threads-b"));
      expect(yield* runsOf(target)).toHaveLength(2);
    })
  );

  it.effect("CC-09: two matches in one thread at once start one run", () =>
    Effect.gen(function* () {
      const { trigger: target } = yield* setup("dsp-same-thread");
      const root = post("dsp-same-thread-root");
      const reply = post("dsp-same-thread-reply", "dsp-same-thread-root");
      yield* Effect.all([match(target, root), match(target, reply)], {
        concurrency: 2,
      });
      expect(yield* runsOf(target)).toHaveLength(1);
    })
  );

  it.effect("TP-06: a failed run doesn't pause the trigger", () =>
    Effect.gen(function* () {
      const { trigger: target } = yield* setup("dsp-failed");
      yield* match(target, post("dsp-failed-a"));
      yield* setRuns(target, { state: "failed" });
      yield* match(target, post("dsp-failed-b"));
      expect(yield* runsOf(target)).toHaveLength(2);
      expect(yield* pauseOf(target)).toBeNull();
      expect(yield* noticesOf(target)).toEqual([]);
    })
  );

  it.effect("a match records its cause and the message it came from", () =>
    Effect.gen(function* () {
      const { admin, trigger: target } = yield* setup("dsp-cause");
      yield* match(target, post("dsp-cause-1"));
      const [view, ...rest] = yield* viewsOf(admin, target);
      expect(rest).toEqual([]);
      expect(view?.cause).toBe("message");
      expect(view?.source).toMatchObject({
        _tag: "ChatThread",
        excerpt: "Checkout fails on dsp-cause-1",
      });
    })
  );

  it.effect("a due slot records the schedule as its cause", () =>
    Effect.gen(function* () {
      const { admin, trigger: target } = yield* scheduled("dsp-cause-due");
      yield* due(target, SLOT);
      expect((yield* viewsOf(admin, target)).map(({ cause }) => cause)).toEqual(
        ["schedule"]
      );
    })
  );

  it.effect("a fire past the daily cap is recorded as a skip, once", () =>
    Effect.gen(function* () {
      const { admin, trigger: target } = yield* setup("dsp-skip-cap");
      for (const index of [1, 2, 3, 4, 5]) {
        yield* match(target, post(`dsp-skip-cap-${index}`));
      }
      expect(yield* skipsOf(admin)).toEqual([
        {
          id: expect.stringMatching(SKIP_ID),
          triggerId: target.id,
          reason: "daily_limit",
          fired: {
            _tag: "Matched",
            conversationId: SUPPORT,
            messageId: ExternalId.make("dsp-skip-cap-4"),
          },
          wouldFireAt: null,
          at: expect.any(Date),
        },
      ]);
    })
  );

  it.effect(
    "a fire refused for a broken key or a demoted owner is recorded",
    () =>
      Effect.gen(function* () {
        const broken = yield* setup("dsp-skip-key");
        yield* breakKey(broken.key);
        yield* match(broken.trigger, post("dsp-skip-key-1"));
        expect(yield* skipReasonsOf(broken.trigger)).toEqual(["key_broken"]);

        const demoted = yield* setup("dsp-skip-admin");
        yield* demote(demoted.admin);
        yield* match(demoted.trigger, post("dsp-skip-admin-1"));
        expect(yield* skipReasonsOf(demoted.trigger)).toEqual(["not_admin"]);
      })
  );

  it.effect("a fire for a trigger that is off or too old records nothing", () =>
    Effect.gen(function* () {
      const { admin, trigger: target } = yield* setup("dsp-skip-off");
      yield* match(
        target,
        post("dsp-skip-off-old", "dsp-skip-off-old", new Date(0))
      );
      yield* Effect.flatMap(Triggers, (triggers) =>
        triggers.toggle(admin, target.id, false)
      );
      yield* match(target, post("dsp-skip-off-1"));
      expect(yield* skipReasonsOf(target)).toEqual([]);
    })
  );

  it.effect(
    "a slot refused while a run is open is recorded as an overlap",
    () =>
      Effect.gen(function* () {
        const { trigger: target } = yield* scheduled("dsp-skip-overlap");
        yield* due(target, SLOT);
        yield* setRuns(target, { state: "working", createdAt: new Date() });
        yield* due(target, nextDay(SLOT));
        expect(yield* skipReasonsOf(target)).toEqual(["overlap"]);
      })
  );

  it.effect("a due slot starts one run whose id is the slot", () =>
    Effect.gen(function* () {
      const { admin, trigger: target } = yield* scheduled("dsp-due");
      yield* due(target, SLOT);
      yield* due(target, SLOT);
      const runs = yield* runsOf(target);
      expect(runs.map(({ id }) => id)).toEqual([
        scheduleRunId(admin.organizationId, target.id, SLOT),
      ]);
    })
  );

  it.effect(
    "the tightest schedule, a slot every day for a week delivered twice each, starts one run per slot",
    () =>
      Effect.gen(function* () {
        const { admin, trigger: target } = yield* scheduled("dsp-tightest");
        const week = Array.from(
          { length: 7 },
          (_, day) =>
            new Date(SLOT.getTime() + Duration.toMillis(Duration.days(day)))
        );
        yield* Effect.forEach(week, (slot) =>
          Effect.all([due(target, slot), due(target, slot)], {
            concurrency: 2,
          }).pipe(
            Effect.zipRight(setRuns(target, { state: "done", createdAt: slot }))
          )
        );
        const runs = yield* runsOf(target);
        expect(runs.map(({ id }) => id).sort()).toEqual(
          week
            .map((slot) => scheduleRunId(admin.organizationId, target.id, slot))
            .sort()
        );
        expect(yield* skipReasonsOf(target)).toEqual([]);
      })
  );

  it.effect(
    "SC-19: a due slot is refused while a run younger than 6 hours is open",
    () =>
      Effect.gen(function* () {
        const { trigger: target } = yield* scheduled("dsp-overlap");
        yield* due(target, SLOT);
        yield* setRuns(target, { state: "working", createdAt: new Date() });
        yield* due(target, nextDay(SLOT));
        expect(yield* runsOf(target)).toHaveLength(1);
        yield* setRuns(target, {
          createdAt: new Date(
            Date.now() - Duration.toMillis(Duration.hours(7))
          ),
        });
        yield* due(target, nextDay(nextDay(SLOT)));
        expect(yield* runsOf(target)).toHaveLength(2);
      })
  );

  it.effect(
    "SC-21: an unentitled org's slots start nothing; the next one after does",
    () =>
      Effect.gen(function* () {
        const { admin, trigger: target } = yield* scheduled("dsp-due-off");
        unentitled.add(admin.organizationId);
        const week = Array.from(
          { length: 7 },
          (_, day) =>
            new Date(SLOT.getTime() + Duration.toMillis(Duration.days(day)))
        );
        yield* Effect.forEach(week, (slot) => due(target, slot));
        expect(yield* runsOf(target)).toEqual([]);
        unentitled.delete(admin.organizationId);
        const next = new Date(
          SLOT.getTime() + Duration.toMillis(Duration.days(7))
        );
        yield* due(target, next);
        expect((yield* runsOf(target)).map(({ id }) => id)).toEqual([
          scheduleRunId(admin.organizationId, target.id, next),
        ]);
        expect(yield* pauseOf(target)).toBeNull();
      })
  );

  it.effect(
    "a strict trigger skips a message a relaxed one fires on, and the skip says which level would have",
    () =>
      Effect.gen(function* () {
        const { admin, key, places } = yield* routed("sens-skip");
        const draft: Trigger["routes"] = [{ _tag: "Thread", mode: "draft" }];
        const strict = yield* routedTrigger(admin, key, draft, "strict");
        const relaxed = yield* routedTrigger(admin, key, draft, "relaxed");
        yield* judged(admin, places.support, "sens-skip-1", 0.6);
        expect(yield* runsOf(strict)).toEqual([]);
        expect(yield* runsOf(relaxed)).toHaveLength(1);
        const [skip, ...rest] = yield* skipsOf(admin);
        expect(rest).toEqual([]);
        expect(skip).toMatchObject({
          triggerId: strict.id,
          reason: "below_sensitivity",
          wouldFireAt: "standard",
          fired: { _tag: "Matched", score: { sensitivity: "strict" } },
        });
        const [view] = yield* viewsOf(admin, relaxed);
        expect(view?.match).toMatchObject({
          sensitivity: "relaxed",
          typeP: expect.closeTo(0.6),
          aboutP: null,
          drafted: false,
        });
      })
  );

  it.effect("a message under the near-miss floor records nothing", () =>
    Effect.gen(function* () {
      const { admin, key, places } = yield* routed("sens-floor");
      const strict = yield* routedTrigger(
        admin,
        key,
        [{ _tag: "Thread", mode: "draft" }],
        "strict"
      );
      yield* judged(admin, places.support, "sens-floor-1", 0.45);
      expect(yield* runsOf(strict)).toEqual([]);
      expect(yield* skipsOf(admin)).toEqual([]);
    })
  );

  it.effect(
    "a relaxed match never posts: its post routes become drafts and the run says so",
    () =>
      Effect.gen(function* () {
        const { admin, key, places } = yield* routed("sens-draft");
        const posts: Trigger["routes"] = [
          { _tag: "Thread", mode: "post" },
          { _tag: "Channel", conversationId: places.eng, mode: "post" },
        ];
        const standard = yield* routedTrigger(admin, key, posts, "standard");
        const relaxed = yield* routedTrigger(admin, key, posts, "relaxed");
        yield* judged(admin, places.support, "sens-draft-1", 0.95);
        const [posting] = yield* runsOf(standard);
        const [drafting] = yield* runsOf(relaxed);
        expect(posting).toMatchObject({
          preapproved: ["messages_create"],
          places: [{ conversationId: places.eng }],
          match: { sensitivity: "standard", drafted: false },
        });
        expect(drafting).toMatchObject({
          preapproved: [],
          places: [],
          match: { sensitivity: "relaxed", drafted: true },
        });
      })
  );

  it.effect(
    "LK-01: a connected agent's run on a shared source may post only to the internal channel; the source stays a read",
    () =>
      Effect.gen(function* () {
        const { admin, key, places } = yield* routed("lk01");
        const target = yield* routedTrigger(admin, key, [
          { _tag: "Thread", mode: "post" },
          { _tag: "Channel", conversationId: places.eng, mode: "post" },
        ]);
        yield* match(target, post("lk01-1"), places.support);
        const [run] = yield* runsOf(target);
        expect(run).toMatchObject({
          preapproved: ["messages_create"],
          places: [{ conversationId: places.eng }],
          reads: [places.support],
        });
      })
  );

  it.effect(
    "LK-04: a run whose routes are all drafts pre-approves nothing and reads anywhere",
    () =>
      Effect.gen(function* () {
        const { admin, key, places } = yield* routed("lk04");
        const target = yield* routedTrigger(admin, key, [
          { _tag: "Thread", mode: "draft" },
        ]);
        yield* match(target, post("lk04-1"), places.support);
        const [run] = yield* runsOf(target);
        expect(run).toMatchObject({ preapproved: [], places: [], reads: null });
      })
  );

  it.effect(
    "Try it drops every route, so its run pre-approves nothing and reads anywhere",
    () =>
      Effect.gen(function* () {
        const { admin, key, places } = yield* routed("try");
        const target = yield* routedTrigger(admin, key, [
          { _tag: "Thread", mode: "post" },
          { _tag: "Channel", conversationId: places.eng, mode: "post" },
        ]);
        expect(tagOf(yield* tryNow(admin, target))).toBe("Ran");
        const [run] = yield* runsOf(target);
        expect(run).toMatchObject({ preapproved: [], places: [], reads: null });
      })
  );

  it.effect(
    "LK-07: editing the trigger mid-run to add a post route leaves the running run's snapshot alone",
    () =>
      Effect.gen(function* () {
        const { admin, key, places } = yield* routed("lk07");
        const target = yield* routedTrigger(admin, key, [
          { _tag: "Thread", mode: "draft" },
        ]);
        yield* match(target, post("lk07-1"), places.support);
        yield* Effect.flatMap(Triggers, (triggers) =>
          triggers.update(admin, target.id, {
            name: target.name,
            scope: target.scope,
            when: target.when,
            agent: { _tag: "Connected", connectionId: key, targetId: "demo" },
            prompt: target.prompt,
            routes: [
              { _tag: "Channel", conversationId: places.eng, mode: "post" },
            ],
          })
        );
        expect((yield* stored(target)).trigger.routes).toEqual([
          { _tag: "Channel", conversationId: places.eng, mode: "post" },
        ]);
        const [run] = yield* runsOf(target);
        expect(run).toMatchObject({ preapproved: [], places: [], reads: null });
      })
  );

  it.effect(
    "LK-08: a guest who joins the destination after save turns the post into a draft at run start",
    () =>
      Effect.gen(function* () {
        const { admin, key, places } = yield* routed("lk08");
        const target = yield* routedTrigger(admin, key, [
          { _tag: "Channel", conversationId: places.eng, mode: "post" },
        ]);
        yield* seatIn(admin, places.eng, [{ id: "Ulk08X", guest: true }]);
        yield* match(target, post("lk08-1"), places.support);
        const [run] = yield* runsOf(target);
        expect(run).toMatchObject({ preapproved: [], places: [] });
      })
  );

  it.effect(
    "LK-17: a connected agent's post into a Slack Connect channel is never pre-approved",
    () =>
      Effect.gen(function* () {
        const { admin, key, places } = yield* routed("lk17");
        const target = yield* routedTrigger(admin, key, [
          { _tag: "Channel", conversationId: places.support, mode: "post" },
        ]);
        yield* match(target, post("lk17-1"), places.eng);
        const [run] = yield* runsOf(target);
        expect(run).toMatchObject({ preapproved: [], places: [] });
      })
  );
});

const asAgent = (owner: Member, runId?: AgentRunId): Member => ({
  ...owner,
  agent: {
    agentId: AgentId.make("agent_try"),
    credential: "api_key",
    name: "Claude",
    scopes: ["messages:write"],
    ...(runId === undefined
      ? {}
      : {
          run: {
            runId,
            organizationId: owner.organizationId,
            place: {},
            tools: [],
          },
        }),
  },
});

const tryNow = (caller: Member, target: Trigger) =>
  Effect.either(
    Effect.flatMap(TriggerTry, (tries) => tries.runNow(caller, target.id))
  );

const tryRetry = (caller: Member, runId: AgentRunId) =>
  Effect.either(
    Effect.flatMap(TriggerTry, (tries) => tries.retry(caller, runId))
  );

const tagOf = <A>(result: Either.Either<A, { readonly _tag: string }>) =>
  Either.match(result, { onLeft: ({ _tag }) => _tag, onRight: () => "Ran" });

interface Arranged {
  readonly admin: Member;
  readonly key: AgentConnectionId;
  readonly slug: string;
  readonly trigger: Trigger;
}

type Step = (
  setup: Arranged
) => Effect.Effect<
  unknown,
  unknown,
  Layer.Layer.Success<typeof DispatchTestLive>
>;

const GUARDRAILS: readonly {
  readonly name: string;
  readonly arrange: Step;
  readonly runs: number;
  readonly paused: NonNullable<Trigger["paused"]>["reason"] | null;
}[] = [
  { name: "an on trigger", arrange: () => Effect.void, runs: 1, paused: null },
  {
    name: "a disabled trigger",
    arrange: ({ admin, trigger: target }) =>
      Effect.flatMap(Triggers, (triggers) =>
        triggers.toggle(admin, target.id, false)
      ),
    runs: 0,
    paused: null,
  },
  {
    name: "an unentitled org",
    arrange: ({ admin }) =>
      Effect.sync(() => unentitled.add(admin.organizationId)),
    runs: 0,
    paused: null,
  },
  {
    name: "a team trigger whose owner is no longer an admin",
    arrange: ({ admin }) => demote(admin),
    runs: 0,
    paused: null,
  },
  {
    name: "a broken key",
    arrange: ({ key }) => breakKey(key),
    runs: 0,
    paused: "key_broken",
  },
  {
    name: "the daily cap",
    arrange: ({ slug, trigger: target }) =>
      Effect.forEach([1, 2, 3], (index) =>
        match(target, post(`${slug}-cap-${index}`))
      ),
    runs: 3,
    paused: "daily_limit",
  },
];

const ENTRIES: readonly { readonly name: string; readonly attempt: Step }[] = [
  {
    name: "fire",
    attempt: ({ slug, trigger: target }) =>
      match(target, post(`${slug}-attempt`)),
  },
  {
    name: "run now",
    attempt: ({ admin, trigger: target }) => tryNow(admin, target),
  },
];

it.live(DispatchTestLive)("trigger run now", (it) => {
  for (const [entryIndex, entry] of ENTRIES.entries()) {
    for (const [caseIndex, guardrail] of GUARDRAILS.entries()) {
      it.effect(`${entry.name} obeys ${guardrail.name}`, () =>
        Effect.gen(function* () {
          const slug = `try-${entryIndex}-${caseIndex}`;
          const { admin, key, trigger: target } = yield* setup(slug);
          const arranged = { admin, key, slug, trigger: target };
          yield* guardrail.arrange(arranged);
          yield* entry.attempt(arranged);
          expect(yield* runsOf(target)).toHaveLength(guardrail.runs);
          expect((yield* pauseOf(target))?.reason ?? null).toBe(
            guardrail.paused
          );
        })
      );
    }
  }

  it.effect(
    "a run now is never deduplicated and shows in the trigger's history",
    () =>
      Effect.gen(function* () {
        const { admin, trigger: target } = yield* setup("try-history");
        const ids = [
          yield* tryNow(admin, target),
          yield* tryNow(admin, target),
        ].map((result) => Either.getOrThrow(result).runId);
        expect(new Set(ids).size).toBe(2);
        const history = yield* Effect.flatMap(Triggers, (triggers) =>
          triggers.runs(admin)
        );
        expect(history.map(({ id }) => id)).toEqual(
          expect.arrayContaining(ids)
        );
        expect(yield* runsOf(target)).toHaveLength(2);
      })
  );

  it.effect(
    "a run now stores an empty routes snapshot, so its settle drafts nothing",
    () =>
      Effect.gen(function* () {
        const { admin, trigger: target } = yield* setup("try-routes");
        yield* exec((db) =>
          db
            .update(trigger)
            .set({
              routes: [
                { _tag: "Channel", conversationId: SUPPORT, mode: "draft" },
                { _tag: "Me" },
              ],
            })
            .where(eq(trigger.id, target.id))
        );
        Either.getOrThrow(yield* tryNow(admin, target));
        expect((yield* runsOf(target)).map(({ routes }) => routes)).toEqual([
          [],
        ]);
      })
  );

  it.effect("AK-08: run now is refused inside a trigger's run", () =>
    Effect.gen(function* () {
      const { admin, trigger: target } = yield* setup("try-inside");
      yield* match(target, post("try-inside-1"));
      const [own] = yield* runsOf(target);
      expect(
        tagOf(yield* tryNow(asAgent(admin, own?.id as AgentRunId), target))
      ).toBe("Forbidden");
      expect(yield* runsOf(target)).toHaveLength(1);
      expect(tagOf(yield* tryNow(asAgent(admin), target))).toBe("Ran");
    })
  );

  it.effect("run now on someone else's personal trigger is not found", () =>
    Effect.gen(function* () {
      const { admin, trigger: target } = yield* setup("try-other", "personal");
      const other = yield* seedMember(admin.organizationId, "try-other-b");
      expect(tagOf(yield* tryNow(other, target))).toBe("TriggerNotFound");
      expect(yield* runsOf(target)).toEqual([]);
    })
  );

  it.effect("a run now records manual as its cause", () =>
    Effect.gen(function* () {
      const { admin, trigger: target } = yield* setup("try-cause");
      Either.getOrThrow(yield* tryNow(admin, target));
      const [manual] = yield* viewsOf(admin, target);
      expect(manual?.cause).toBe("manual");
      const retried = Either.getOrThrow(
        yield* tryRetry(admin, manual?.id as AgentRunId)
      );
      expect(
        (yield* viewsOf(admin, target)).find(({ id }) => id === retried.runId)
          ?.cause
      ).toBe("retry");
    })
  );

  it.effect(
    "a retry starts a fresh run for the same fire and says it is a retry",
    () =>
      Effect.gen(function* () {
        const { admin, trigger: target } = yield* setup("try-retry");
        yield* match(target, post("try-retry-1"));
        const [first] = yield* runsOf(target);
        const retried = Either.getOrThrow(
          yield* tryRetry(admin, first?.id as AgentRunId)
        );
        expect(retried.runId).not.toBe(first?.id);
        const views = yield* viewsOf(admin, target);
        expect(views.map(({ cause }) => cause).toSorted()).toEqual([
          "message",
          "retry",
        ]);
        expect(views.find(({ id }) => id === retried.runId)?.source).toEqual(
          views.find(({ id }) => id === first?.id)?.source
        );
      })
  );

  it.effect("a retry of a scheduled run reruns the same slot", () =>
    Effect.gen(function* () {
      const { admin, trigger: target } = yield* scheduled("try-retry-due");
      yield* due(target, SLOT);
      const [first] = yield* runsOf(target);
      const retried = Either.getOrThrow(
        yield* tryRetry(admin, first?.id as AgentRunId)
      );
      expect(retried.runId).not.toBe(first?.id);
      expect(
        (yield* viewsOf(admin, target)).find(({ id }) => id === retried.runId)
          ?.cause
      ).toBe("retry");
    })
  );

  it.effect(
    "a retry is refused for strangers, plain runs and trigger runs",
    () =>
      Effect.gen(function* () {
        const { admin, trigger: target } = yield* setup("try-retry-guard");
        yield* match(target, post("try-retry-guard-1"));
        const [first] = yield* runsOf(target);
        const runId = first?.id as AgentRunId;
        const outsider = yield* seedOrganization("try-retry-guard-out");
        const teammate = yield* seedMember(admin.organizationId, "try-retry-b");
        expect(tagOf(yield* tryRetry(outsider, runId))).toBe("RunNotFound");
        expect(tagOf(yield* tryRetry(teammate, runId))).toBe("Forbidden");
        expect(tagOf(yield* tryRetry(asAgent(admin, runId), runId))).toBe(
          "Forbidden"
        );
        expect(
          tagOf(yield* tryRetry(admin, "arun_missing" as AgentRunId))
        ).toBe("RunNotFound");
        yield* setRuns(target, { triggerId: null });
        expect(tagOf(yield* tryRetry(admin, runId))).toBe("RunNotFound");
      })
  );

  const CROSS_ORG: readonly {
    readonly name: string;
    readonly call: (
      caller: Member,
      target: Trigger,
      key: AgentConnectionId
    ) => Effect.Effect<
      unknown,
      { readonly _tag: string },
      Triggers | TriggerTry
    >;
  }[] = [
    {
      name: "get",
      call: (caller, target) =>
        Effect.flatMap(Triggers, (triggers) => triggers.get(caller, target.id)),
    },
    {
      name: "update",
      call: (caller, target, key) =>
        Effect.flatMap(Triggers, (triggers) =>
          triggers.update(caller, target.id, {
            ...bugDraft(key),
            name: "Taken over",
          })
        ),
    },
    {
      name: "pause",
      call: (caller, target) =>
        Effect.flatMap(Triggers, (triggers) =>
          triggers.pause(caller, target.id)
        ),
    },
    {
      name: "remove",
      call: (caller, target) =>
        Effect.flatMap(Triggers, (triggers) =>
          triggers.remove(caller, target.id)
        ),
    },
    {
      name: "set_enabled",
      call: (caller, target) =>
        Effect.flatMap(Triggers, (triggers) =>
          triggers.toggle(caller, target.id, false)
        ),
    },
    {
      name: "run_now",
      call: (caller, target) =>
        Effect.flatMap(TriggerTry, (tries) => tries.runNow(caller, target.id)),
    },
  ];

  for (const [index, op] of CROSS_ORG.entries()) {
    it.effect(
      `AK-17: ${op.name} with another org's trigger id is not found and changes nothing`,
      () =>
        Effect.gen(function* () {
          const { key, trigger: target } = yield* setup(`try-xorg-${index}`);
          const { admin: outsider, key: theirKey } = yield* setup(
            `try-xorg-${index}-b`
          );
          const before = yield* stored(target);
          const result = yield* Effect.either(
            op.call(outsider, target, theirKey)
          );
          expect(tagOf(result)).toBe("TriggerNotFound");
          expect(yield* stored(target)).toEqual(before);
          expect(yield* runsOf(target)).toEqual([]);
          expect(key).not.toBe(theirKey);
        })
    );
  }

  it.effect(
    "AK-06: a trigger an agent creates is saved off with one Turn on card",
    () =>
      Effect.gen(function* () {
        const {
          admin,
          key,
          trigger: byPerson,
        } = yield* setup("try-agent-create");
        expect(yield* noticesOf(byPerson)).toEqual([]);
        for (const caller of [
          asAgent(admin),
          asAgent(admin, "arun_try" as AgentRunId),
        ]) {
          const saved = yield* Effect.flatMap(Triggers, (triggers) =>
            triggers.create(caller, bugDraft(key))
          );
          expect(saved.enabled).toBe(false);
          expect((yield* stored(saved)).enabledAt).toBeNull();
          const [card, ...rest] = yield* noticesOf(saved);
          expect(rest).toEqual([]);
          expect(card).toEqual(turnOnOf(admin, saved));
          const savedAt = new Date(Number(card?.stepKey.split(":").at(-1)));
          yield* Effect.flatMap(TriggerNotices, (notices) =>
            notices.turnOn(admin, saved, savedAt)
          );
          expect(yield* noticesOf(saved)).toEqual([card]);
        }
      })
  );

  it.effect(
    "AK-07: an agent's update turns the rule off; a person's keeps its state",
    () =>
      Effect.gen(function* () {
        const { admin, key, trigger: target } = yield* setup("try-update");
        const update = (caller: Member) =>
          Effect.flatMap(Triggers, (triggers) =>
            triggers.update(caller, target.id, bugDraft(key))
          );
        expect((yield* update(admin)).enabled).toBe(true);
        expect(yield* noticesOf(target)).toEqual([]);
        expect((yield* update(asAgent(admin))).enabled).toBe(false);
        expect((yield* update(asAgent(admin))).enabled).toBe(false);
        expect((yield* update(admin)).enabled).toBe(false);
        expect(yield* noticesOf(target)).toEqual([turnOnOf(admin, target)]);
      })
  );
});
