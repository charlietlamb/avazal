import { expect } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Billing, billingOff } from "@avazal/billing/ports/billing";
import type { ChatChange } from "@avazal/chat/domain/changes";
import { ChatPreferencesStore } from "@avazal/chat/repositories/chat-preferences";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { ChatDraftsLive } from "@avazal/chat/repositories/messages/chat-drafts";
import { Database } from "@avazal/db/client";
import {
  agentRun,
  ambientReceipt,
  brainLink,
  chatConversation,
  chatDraft,
  trigger as triggerTable,
} from "@avazal/db/schema";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { AmbientEffect, ReceiptId } from "@avazal/schema/ambient/effects";
import { stepKeys } from "@avazal/schema/ambient/step-keys";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import {
  hasSource,
  type ReportRoute,
  type TriggerDraft,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { ConversationKind, SharedState } from "@avazal/schema/chat/chat";
import type {
  ChatProviderId,
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { DEFAULT_NOTICE_SETTINGS } from "@avazal/schema/chat/notices/notice-settings";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eq, like } from "drizzle-orm";
import { Effect, Layer, Option, Schema } from "effect";
import { RouteRun } from "../src/domain/jobs";
import {
  placesNamed,
  runApprovalsOf,
  type ThreadFire,
} from "../src/domain/triggers/routes";
import {
  TriggerRosters,
  TriggerRostersLive,
} from "../src/repositories/trigger-rosters";
import { TriggerStore } from "../src/repositories/trigger-store";
import { AmbientEffects } from "../src/services/ambient-effects";
import {
  TriggerRoutes,
  TriggerRoutesLive,
} from "../src/services/dispatch/trigger-routes";
import { NoticeDelivery } from "../src/services/notices/deliver-notice";
import { RunNotices } from "../src/services/notices/run-notices";
import {
  deleted,
  EffectsTestLive,
  LIST,
  queue,
  resetFakes,
  slack,
  team,
  x,
} from "./support/effects-harness";

const OWNER = x("U0OWNER");
const MAYA = x("U0MAYA");
const OUTSIDER = x("U0OUT");
const ROOT = "1.000100";

const userOnlyOrganizations = new Map<string, string>();
const routedEntities = new Map<string, string | undefined>();

const RoutesTestLive = TriggerRoutesLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      ChatDraftsLive,
      TriggerRostersLive,
      Layer.succeed(
        Billing,
        Billing.of({
          ...billingOff("tests"),
          entitled: ({ id, entityId }) =>
            Effect.sync(() => {
              routedEntities.set(id, entityId);
              return (
                !userOnlyOrganizations.has(id) ||
                userOnlyOrganizations.get(id) === entityId
              );
            }),
        })
      )
    )
  ),
  Layer.provideMerge(EffectsTestLive)
);

const exec = <A>(run: (db: typeof Database.Service) => Promise<A>) =>
  Effect.flatMap(Database, (db) => Effect.promise(() => run(db)));

const person = (externalId: ExternalId): ChatChange => ({
  _tag: "MemberUpserted",
  member: {
    externalId,
    orgExternalId: null,
    kind: "person",
    name: externalId,
    displayName: null,
    title: null,
    email: null,
    avatarUrl: null,
    avatarImages: [],
    timeZone: null,
    pronouns: null,
    fields: [],
    status: null,
    deleted: false,
    guest: false,
    admin: false,
  },
});

const joined = (
  conversationId: ExternalId,
  memberId: ExternalId,
  state: "joined" | "left" = "joined"
): ChatChange => ({
  _tag: "MembershipSet",
  conversationId,
  memberId,
  state,
  at: new Date(0),
});

const room = (
  name: string,
  kind: ConversationKind,
  members: readonly ExternalId[],
  shared: SharedState = "none"
): ChatChange[] => [
  {
    _tag: "ConversationUpserted",
    conversation: {
      externalId: x(`C0${name.toUpperCase()}`),
      kind,
      name,
      topic: null,
      purpose: null,
      dmMemberId: null,
      shared,
      archived: false,
      readOnly: false,
      postingRestricted: false,
      threadsRestricted: false,
      tabs: [],
      huddle: null,
    },
  },
  ...members.map((memberId) => joined(x(`C0${name.toUpperCase()}`), memberId)),
  {
    _tag: "ConversationMembersSet",
    conversationId: x(`C0${name.toUpperCase()}`),
    memberIds: members,
  },
];

const ROOMS = {
  eng: room("eng", "private", [OWNER, MAYA]),
  general: room("general", "channel", [OWNER, MAYA]),
  tasks: room("tasks", "private", [OWNER, MAYA]),
  partner: room("partner", "private", [OWNER, MAYA], "external"),
  triage: room("triage", "private", [OWNER]),
  leads: room("leads", "private", [OWNER, MAYA]),
} as const;

type Room = keyof typeof ROOMS;

interface World {
  readonly maya: Member;
  readonly owner: Member;
  readonly rooms: Readonly<Record<Room, ConversationId>>;
  readonly source: ConversationId;
  readonly workspaceId: ChatWorkspaceId;
}

const world = (slug: string, provider: ChatProviderId = "sandbox") =>
  Effect.gen(function* () {
    const { maya, owner, workspaceId, message } = yield* team(slug, provider);
    yield* (yield* ChatStore).apply(workspaceId, [
      person(OWNER),
      person(MAYA),
      person(OUTSIDER),
      ...Object.values(ROOMS).flat(),
    ]);
    const rows = yield* exec((db) =>
      db
        .select({ id: chatConversation.id, name: chatConversation.externalId })
        .from(chatConversation)
        .where(eq(chatConversation.workspaceId, workspaceId))
    );
    const idOf = (name: string) =>
      rows.find((row) => row.name === `C0${name.toUpperCase()}`)
        ?.id as ConversationId;
    const rooms = Object.fromEntries(
      Object.keys(ROOMS).map((name) => [name, idOf(name)])
    ) as Record<Room, ConversationId>;
    return {
      maya,
      owner,
      rooms,
      source: message.conversationId,
      workspaceId,
    } satisfies World;
  });

const draftTo = (conversationId: ConversationId): ReportRoute => ({
  _tag: "Channel",
  conversationId,
  mode: "draft",
});

const postTo = (conversationId: ConversationId): ReportRoute => ({
  _tag: "Channel",
  conversationId,
  mode: "post",
});

const listIn = (conversationId: ConversationId): ReportRoute => ({
  _tag: "List",
  conversationId,
  listId: LIST,
});

const MESSAGE_ME: ReportRoute = { _tag: "Me" };

const deliverQueued = Effect.flatMap(NoticeDelivery, (delivery) =>
  Effect.suspend(() =>
    Effect.forEach(
      queue.enqueued.splice(0),
      ({ job }) =>
        job._tag === "DeliverNotice" ? delivery.deliver(job) : Effect.void,
      { discard: true }
    )
  )
);

const onMessage = (...routes: ReportRoute[]): TriggerDraft => ({
  name: "Support bugs",
  scope: "team",
  when: whenOf({
    _tag: "Message",
    events: ANY,
    conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
  }),
  agent: { _tag: "Avazal" },
  prompt: "Find the cause.",
  routes,
});

const onSchedule = (
  reads: readonly ConversationId[],
  ...routes: ReportRoute[]
): TriggerDraft => ({
  name: "Morning digest",
  scope: "team",
  when: whenOf({ _tag: "Schedule", days: ["monday"], at: "09:00", reads }),
  agent: { _tag: "Avazal" },
  prompt: "Summarise the day.",
  routes,
});

let runs = 0;

const start = (
  { owner, source }: World,
  draft: TriggerDraft,
  snapshot: "routes" | "none" = "routes"
) =>
  Effect.gen(function* () {
    const trigger = yield* Effect.flatMap(TriggerStore, (store) =>
      store.insert(owner, draft, true)
    );
    const fire: ThreadFire = hasSource(trigger.when, "Message")
      ? { source, threadRootId: ROOT }
      : { source: null };
    const known = yield* Effect.flatMap(TriggerRosters, (rosters) =>
      rosters.load(owner.organizationId, placesNamed(trigger, fire))
    );
    const approvals = runApprovalsOf(trigger, fire, known);
    runs += 1;
    const row = yield* Effect.flatMap(RunStore, (store) =>
      store.createWithin(
        {
          id: AgentRunId.make(`arun_routes${runs}`),
          organizationId: owner.organizationId,
          requesterUserId: owner.userId,
          connectionId: null,
          access: "key",
          harness: "claude",
          title: "Checkout fails",
          target: null,
          state: "working",
          externalId: null,
          externalUrl: null,
          source:
            fire.source === null
              ? { _tag: "Direct" }
              : {
                  _tag: "ChatThread",
                  conversationId: source,
                  threadRootId: x(ROOT),
                  messageId: x(ROOT),
                  label: "#effects",
                },
          bound: false,
          cursor: null,
        },
        {
          cause: "message",
          limit: 50,
          since: new Date(0),
          triggerId: trigger.id,
        },
        snapshot === "routes" ? approvals : undefined
      )
    ).pipe(Effect.orDie, Effect.map(Option.getOrThrow));
    return { approvals, run: row, trigger };
  });

const report = (
  run: { readonly id: string; readonly organizationId: string },
  summary: string
) =>
  Effect.flatMap(RunStore, (store) =>
    store.append(run, [
      {
        event: {
          _tag: "Reported",
          summary,
          status: "done",
          outcomes: [],
          source: "agent",
        },
        key: null,
      },
    ])
  );

const routeJob = Schema.decodeUnknownSync(RouteRun);

const settle = (
  run: { readonly id: string; readonly organizationId: string },
  seq = 1
) =>
  Effect.flatMap(TriggerRoutes, (routes) =>
    routes.route(
      routeJob({
        _tag: "RouteRun",
        organizationId: run.organizationId,
        runId: run.id,
        seq,
      })
    )
  );

const decodeEffect = Schema.decodeUnknownSync(AmbientEffect);

const receiptsOf = (runId: string) =>
  Effect.map(
    exec((db) =>
      db
        .select({
          id: ambientReceipt.id,
          stepKey: ambientReceipt.stepKey,
          effect: ambientReceipt.effect,
        })
        .from(ambientReceipt)
        .where(like(ambientReceipt.stepKey, `run:${runId}:%`))
    ),
    (rows) =>
      rows.map(({ id, stepKey, effect }) => ({
        id,
        stepKey,
        effect: decodeEffect(effect),
      }))
  );

const draftsOf = ({ owner }: World) =>
  exec((db) =>
    db
      .select({
        conversationId: chatDraft.conversationId,
        source: chatDraft.source,
        threadRootId: chatDraft.threadRootId,
      })
      .from(chatDraft)
      .where(eq(chatDraft.organizationId, owner.organizationId))
  );

const linksOf = ({ owner }: World) =>
  exec((db) =>
    db
      .select({
        from: brainLink.fromKey,
        to: brainLink.toKey,
        basis: brainLink.basis,
      })
      .from(brainLink)
      .where(eq(brainLink.organizationId, owner.organizationId))
  );

const share = (conversationId: ConversationId) =>
  exec((db) =>
    db
      .update(chatConversation)
      .set({ shared: "external" })
      .where(eq(chatConversation.id, conversationId))
  );

const deliveriesOf = (
  { owner }: World,
  trigger: { readonly id: TriggerId },
  runId: string
) =>
  Effect.flatMap(RunStore, (store) =>
    Effect.map(
      store.listForTriggers(owner.organizationId, [trigger.id]),
      (views) =>
        views
          .find(({ id }) => id === runId)
          ?.report?.deliveries.map(({ route, ok, reason }) => ({
            route,
            ok,
            reason,
          }))
    )
  );

const nothingFrom = (target: World, runId: string) =>
  Effect.gen(function* () {
    expect(yield* receiptsOf(runId)).toEqual([]);
    expect(yield* draftsOf(target)).toEqual([]);
    expect(yield* linksOf(target)).toEqual([]);
  });

it.live(RoutesTestLive, 60_000)("trigger routes on settle", (it) => {
  it.effect(
    "a Channel draft route writes one draft and one draft_ready notice, however often the run settles",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-draft");
        const { run } = yield* start(
          target,
          onMessage(draftTo(target.rooms.eng))
        );
        yield* report(run, "Checkout fails on retry\nmore detail");
        yield* settle(run);
        yield* settle(run);
        yield* settle(run, 2);

        expect(yield* draftsOf(target)).toEqual([
          {
            conversationId: target.rooms.eng,
            source: "assistant",
            threadRootId: null,
          },
        ]);
        const receipts = yield* receiptsOf(run.id);
        expect(receipts.map(({ stepKey }) => stepKey)).toEqual([
          stepKeys.channelDraft(run.id as AgentRunId, target.rooms.eng),
        ]);
        expect(receipts[0]?.effect).toMatchObject({
          _tag: "Notify",
          template: "draft_ready",
          draftState: "placed",
          who: target.owner.memberId,
        });
      })
  );

  it.effect(
    "a Thread draft route writes the report as a draft in the source thread, once",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-thread-draft");
        const { run, trigger } = yield* start(
          target,
          onMessage({ _tag: "Thread", mode: "draft" })
        );
        yield* report(run, "Checkout fails on retry");
        yield* settle(run);
        expect(yield* deliveriesOf(target, trigger, run.id)).toEqual([
          { route: "Thread", ok: true, reason: null },
        ]);
        yield* settle(run);

        expect(yield* draftsOf(target)).toEqual([
          {
            conversationId: target.source,
            source: "assistant",
            threadRootId: ROOT,
          },
        ]);
        const receipts = yield* receiptsOf(run.id);
        expect(receipts.map(({ stepKey }) => stepKey)).toEqual([
          stepKeys.threadDraft(run.id as AgentRunId),
        ]);
        expect(receipts[0]?.effect).toMatchObject({
          _tag: "Notify",
          template: "draft_ready",
          draftState: "placed",
        });
      })
  );

  it.effect(
    "LR-02 LR-07 a List route adds one row however often it settles, titled from the report's first line and linked to the run's source message",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-list");
        const { run } = yield* start(
          target,
          onMessage(listIn(target.rooms.tasks))
        );
        yield* report(run, "\n  Checkout fails on retry  \nsecond line");
        yield* settle(run);
        yield* settle(run);

        const receipts = yield* receiptsOf(run.id);
        expect(receipts.map(({ stepKey }) => stepKey)).toEqual([
          stepKeys.listRow(run.id as AgentRunId, LIST),
        ]);
        expect(receipts[0]?.effect).toMatchObject({
          _tag: "CreateTask",
          conversationId: target.rooms.tasks,
          listId: LIST,
        });
        const links = yield* linksOf(target);
        expect(links).toHaveLength(1);
        expect(links[0]?.basis).toBe("task");
        expect(links[0]?.from).toContain(target.source);
        expect(links[0]?.from).toContain(ROOT);
        expect(links[0]?.from).not.toContain(target.rooms.tasks);
      })
  );

  it.effect("each route that took the report is recorded as delivered", () =>
    Effect.gen(function* () {
      const target = yield* world("rt-delivered");
      const { run, trigger } = yield* start(
        target,
        onMessage(draftTo(target.rooms.eng), listIn(target.rooms.tasks))
      );
      expect(yield* deliveriesOf(target, trigger, run.id)).toBeUndefined();
      yield* report(run, "Checkout fails on retry");
      yield* settle(run);
      expect(yield* deliveriesOf(target, trigger, run.id)).toEqual([
        { route: "Channel", ok: true, reason: null },
        { route: "List", ok: true, reason: null },
      ]);
    })
  );

  it.effect(
    "a route that was dropped or turned down is recorded with its reason",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-undelivered");
        const { run, trigger } = yield* start(
          target,
          onSchedule(
            [target.rooms.leads],
            listIn(target.rooms.tasks),
            draftTo(target.rooms.eng)
          )
        );
        yield* (yield* ChatStore).apply(target.workspaceId, [
          {
            _tag: "ConversationMemberSet",
            conversationId: x("C0TASKS"),
            memberId: OUTSIDER,
            present: true,
          },
          joined(x("C0ENG"), OWNER, "left"),
        ]);
        yield* report(run, "Morning digest");
        yield* settle(run);
        expect(yield* deliveriesOf(target, trigger, run.id)).toEqual([
          {
            route: "List",
            ok: false,
            reason: "The run read a channel that this destination can't see.",
          },
          {
            route: "Channel",
            ok: false,
            reason: "The owner isn't in that channel.",
          },
        ]);
      })
  );

  it.effect(
    "a Me route sends one agent_report notice to the owner and one Slack DM carrying the report, however often the run settles",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-me", "slack");
        yield* resetFakes;
        const { run, trigger } = yield* start(target, onMessage(MESSAGE_ME));
        yield* report(run, "Shipped: billing v2 is live");
        yield* settle(run);
        expect(yield* deliveriesOf(target, trigger, run.id)).toEqual([
          { route: "Me", ok: true, reason: null },
        ]);
        yield* settle(run);
        yield* settle(run, 2);
        yield* deliverQueued;
        yield* deliverQueued;

        const receipts = yield* receiptsOf(run.id);
        expect(receipts.map(({ stepKey }) => stepKey)).toEqual([
          stepKeys.ownerDm(run.id as AgentRunId),
        ]);
        expect(receipts[0]?.effect).toMatchObject({
          _tag: "Notify",
          template: "agent_report",
          who: target.owner.memberId,
          triggerId: trigger.id,
        });
        expect(slack.posted).toHaveLength(1);
        expect(slack.posted[0]?.to.userExternalId).toBe(OWNER);
        expect(JSON.stringify(slack.posted[0]?.message)).toContain(
          "Shipped: billing v2 is live"
        );
      })
  );

  it.effect("a user-only grant routes the owner's report", () =>
    Effect.gen(function* () {
      const target = yield* world("rt-user-grant", "slack");
      userOnlyOrganizations.set(
        target.owner.organizationId,
        target.owner.userId
      );
      const { run, trigger } = yield* start(target, onMessage(MESSAGE_ME));
      yield* report(run, "User access is enabled");
      yield* settle(run);
      expect(routedEntities.get(target.owner.organizationId)).toBe(
        target.owner.userId
      );
      expect(yield* deliveriesOf(target, trigger, run.id)).toEqual([
        { route: "Me", ok: true, reason: null },
      ]);
    })
  );

  it.effect("another user's grant cannot route this owner's report", () =>
    Effect.gen(function* () {
      const target = yield* world("rt-other-user-grant");
      userOnlyOrganizations.set(target.owner.organizationId, "another-user");
      const { run } = yield* start(target, onMessage(MESSAGE_ME));
      yield* report(run, "This report must not be delivered");
      yield* settle(run);
      expect(routedEntities.get(target.owner.organizationId)).toBe(
        target.owner.userId
      );
      yield* nothingFrom(target, run.id);
    })
  );

  it.effect("a schedule trigger with a Me route DMs its owner once", () =>
    Effect.gen(function* () {
      const target = yield* world("rt-me-schedule", "slack");
      yield* resetFakes;
      const { run, trigger } = yield* start(
        target,
        onSchedule([target.rooms.general], MESSAGE_ME)
      );
      yield* report(run, "Three things shipped today");
      yield* settle(run);
      expect(yield* deliveriesOf(target, trigger, run.id)).toEqual([
        { route: "Me", ok: true, reason: null },
      ]);
      yield* settle(run);
      yield* deliverQueued;

      expect(slack.posted).toHaveLength(1);
      expect(slack.posted[0]?.to.userExternalId).toBe(OWNER);
    })
  );

  it.effect(
    "a Me route whose owner turned Slack DMs off is recorded as in-app only and sends no DM",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-me-off", "slack");
        yield* resetFakes;
        yield* Effect.flatMap(ChatPreferencesStore, (preferences) =>
          preferences.set(target.owner, {
            notices: {
              ...DEFAULT_NOTICE_SETTINGS,
              agent: { ...DEFAULT_NOTICE_SETTINGS.agent, slackDm: false },
            },
          })
        );
        const { run, trigger } = yield* start(target, onMessage(MESSAGE_ME));
        yield* report(run, "Shipped");
        yield* settle(run);
        yield* deliverQueued;

        expect(slack.posted).toEqual([]);
        expect(yield* deliveriesOf(target, trigger, run.id)).toEqual([
          {
            route: "Me",
            ok: true,
            reason:
              "Your Slack DMs for agent updates are off, so it’s in your Avazal notifications.",
          },
        ]);
      })
  );

  it.effect(
    "a Me route for an owner with no Slack account says it's in-app only",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-me-noslack");
        const { run, trigger } = yield* start(target, onMessage(MESSAGE_ME));
        yield* report(run, "Shipped");
        yield* settle(run);
        expect(yield* deliveriesOf(target, trigger, run.id)).toEqual([
          {
            route: "Me",
            ok: true,
            reason:
              "No Slack account is linked, so it’s in your Avazal notifications.",
          },
        ]);
      })
  );

  it.effect(
    "a finished run routed to its owner or tried by hand skips the generic run notice, while its questions still reach the owner",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-me-once", "slack");
        const routedRun = yield* start(target, onMessage(MESSAGE_ME));
        const plainRun = yield* start(
          target,
          onMessage(draftTo(target.rooms.eng))
        );
        const triedRun = yield* start(
          target,
          onMessage(draftTo(target.rooms.eng))
        );
        const tried = { ...triedRun.run, triggerCause: "manual", routes: [] };
        yield* Effect.flatMap(RunNotices, (notices) =>
          Effect.all([
            ...[routedRun.run, plainRun.run, tried].map((run) =>
              notices.settled({ run, outcome: "finished", seq: 1 })
            ),
            notices.settled({ run: tried, outcome: "asks", seq: 2 }),
          ])
        );
        const keys = (runId: string) =>
          Effect.map(receiptsOf(runId), (rows) =>
            rows.map(({ stepKey }) => stepKey)
          );
        expect(yield* keys(routedRun.run.id)).toEqual([]);
        expect(yield* keys(plainRun.run.id)).toEqual([
          stepKeys.runNotice(plainRun.run.id as AgentRunId, "finished", 1),
        ]);
        expect(yield* keys(tried.id)).toEqual([
          stepKeys.runNotice(tried.id as AgentRunId, "asks", 2),
        ]);
      })
  );

  it.effect(
    "LR-08 Undo on the List row deletes the row and its source link",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-undo");
        const { run } = yield* start(
          target,
          onMessage(listIn(target.rooms.tasks))
        );
        yield* report(run, "Checkout fails on retry");
        yield* settle(run);

        const [row] = yield* receiptsOf(run.id);
        const itemId =
          row?.effect._tag === "CreateTask" ? row.effect.itemId : "";
        expect(itemId).not.toBe("");
        yield* Effect.flatMap(AmbientEffects, (effects) =>
          effects.undo(
            target.owner,
            Schema.decodeUnknownSync(ReceiptId)(row?.id)
          )
        );

        expect(deleted).toContain(itemId);
        const links = yield* exec((db) =>
          db
            .select({ undoneAt: brainLink.undoneAt })
            .from(brainLink)
            .where(eq(brainLink.organizationId, target.owner.organizationId))
        );
        expect(links).toHaveLength(1);
        expect(links[0]?.undoneAt).not.toBeNull();
      })
  );

  it.effect(
    "LR-03 a List conversation shared after the run started gets no row",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-shared");
        const { run } = yield* start(
          target,
          onMessage(listIn(target.rooms.tasks))
        );
        yield* share(target.rooms.tasks);
        yield* report(run, "Found it");
        yield* settle(run);
        yield* nothingFrom(target, run.id);
      })
  );

  it.effect(
    "a List route in a shared conversation never reaches the snapshot",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-shared-start");
        const { approvals, run } = yield* start(
          target,
          onMessage(listIn(target.rooms.partner))
        );
        expect(approvals.routes).toEqual([]);
        yield* report(run, "Found it");
        yield* settle(run);
        yield* nothingFrom(target, run.id);
      })
  );

  it.effect(
    "post routes are left to the agent, which already posted them",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-post");
        const { approvals, run } = yield* start(
          target,
          onMessage(
            { _tag: "Thread", mode: "post" },
            postTo(target.rooms.general)
          )
        );
        expect(approvals.preapproved).toEqual(["messages_create"]);
        expect(approvals.routes).toEqual([]);
        yield* report(run, "Posted the fix");
        yield* settle(run);
        yield* nothingFrom(target, run.id);
      })
  );

  it.effect("LR-06 a finished run with an empty report sends nothing", () =>
    Effect.gen(function* () {
      const target = yield* world("rt-empty");
      const routes = [draftTo(target.rooms.eng), listIn(target.rooms.tasks)];
      const silent = yield* start(target, onMessage(...routes));
      yield* settle(silent.run);
      const blank = yield* start(target, onMessage(...routes));
      yield* report(blank.run, "  \n ");
      yield* settle(blank.run);
      yield* nothingFrom(target, silent.run.id);
      yield* nothingFrom(target, blank.run.id);
    })
  );

  it.effect(
    "a route added to the trigger after the run started is ignored",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-edited");
        const { run, trigger } = yield* start(
          target,
          onMessage(listIn(target.rooms.tasks))
        );
        yield* exec((db) =>
          db
            .update(triggerTable)
            .set({
              routes: [listIn(target.rooms.tasks), draftTo(target.rooms.eng)],
            })
            .where(eq(triggerTable.id, trigger.id))
        );
        yield* report(run, "Found it");
        yield* settle(run);
        expect(yield* draftsOf(target)).toEqual([]);
        expect(
          (yield* receiptsOf(run.id)).map(({ stepKey }) => stepKey)
        ).toEqual([stepKeys.listRow(run.id as AgentRunId, LIST)]);
      })
  );

  it.effect(
    "a run with no routes snapshot, like one from before 0109, does nothing",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-null");
        const { run } = yield* start(
          target,
          onMessage(draftTo(target.rooms.eng), listIn(target.rooms.tasks)),
          "none"
        );
        const [stored] = yield* exec((db) =>
          db
            .select({ routes: agentRun.routes })
            .from(agentRun)
            .where(eq(agentRun.id, run.id))
        );
        expect(stored?.routes).toBeNull();
        yield* report(run, "Found it");
        yield* settle(run);
        yield* nothingFrom(target, run.id);
      })
  );

  it.effect(
    "the row is skipped when the owner can no longer see the run's source",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-left");
        const { run } = yield* start(
          target,
          onMessage(listIn(target.rooms.tasks))
        );
        yield* (yield* ChatStore).apply(target.workspaceId, [
          joined(x("C0EFFECTS"), OWNER, "left"),
        ]);
        yield* report(run, "Found it");
        yield* settle(run);
        yield* nothingFrom(target, run.id);
      })
  );

  it.effect(
    "a draft is skipped when the trigger changed hands after the run started",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-owner");
        const { run, trigger } = yield* start(
          target,
          onMessage(draftTo(target.rooms.eng))
        );
        yield* exec((db) =>
          db
            .update(triggerTable)
            .set({ ownerUserId: target.maya.userId })
            .where(eq(triggerTable.id, trigger.id))
        );
        yield* report(run, "Found it");
        yield* settle(run);
        yield* nothingFrom(target, run.id);
      })
  );

  it.effect(
    "leak: a declared read someone at the destination can't see turns a post into a draft, and the observer drafts it",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-leak-read");
        const { approvals, run } = yield* start(
          target,
          onSchedule([target.rooms.triage], postTo(target.rooms.eng))
        );
        expect(approvals.preapproved).toEqual([]);
        expect(approvals.routes).toEqual([draftTo(target.rooms.eng)]);
        yield* report(run, "Two bugs overnight");
        yield* settle(run);
        expect(
          (yield* draftsOf(target)).map(({ conversationId }) => conversationId)
        ).toEqual([target.rooms.eng]);
      })
  );

  it.effect(
    "leak: a schedule with no reads is stored confined to its routed channel, and with none it reads nothing",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-schedule-reads");
        const routed = yield* start(
          target,
          onSchedule([], draftTo(target.rooms.eng))
        );
        const bare = yield* start(target, onSchedule([]));
        expect(routed.run.reads).toEqual([target.rooms.eng]);
        expect(bare.run.reads).toEqual([]);
      })
  );

  it.effect(
    "leak: a rule watching private #leads adds its row to a private list of the same people and drops it in public #general",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-leak-leads");
        const leads = { ...target, source: target.rooms.leads };
        const kept = yield* start(leads, onMessage(listIn(target.rooms.tasks)));
        const dropped = yield* start(
          leads,
          onMessage(listIn(target.rooms.general))
        );
        expect(dropped.approvals.routes).toEqual([]);
        for (const { run } of [kept, dropped]) {
          yield* report(run, "Lead from Acme");
          yield* settle(run);
        }
        expect(
          (yield* receiptsOf(kept.run.id)).map(({ stepKey }) => stepKey)
        ).toEqual([stepKeys.listRow(kept.run.id as AgentRunId, LIST)]);
        expect(yield* receiptsOf(dropped.run.id)).toEqual([]);
      })
  );

  it.effect(
    "leak: a List row is dropped when someone who can't see a declared read joins the list after the run started",
    () =>
      Effect.gen(function* () {
        const target = yield* world("rt-leak-joined");
        const { approvals, run } = yield* start(
          target,
          onSchedule([target.rooms.leads], listIn(target.rooms.tasks))
        );
        expect(approvals.routes).toEqual([listIn(target.rooms.tasks)]);
        yield* (yield* ChatStore).apply(target.workspaceId, [
          {
            _tag: "ConversationMemberSet",
            conversationId: x("C0TASKS"),
            memberId: OUTSIDER,
            present: true,
          },
        ]);
        yield* report(run, "Morning digest");
        yield* settle(run);
        expect(yield* receiptsOf(run.id)).toEqual([]);
      })
  );
});
