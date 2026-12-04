import { expect } from "bun:test";
import {
  Connections,
  ConnectionsLive,
} from "@avazal/agents/repositories/connections";
import { RunStore, RunStoreLive } from "@avazal/agents/repositories/run-store";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { RunWakeLive } from "@avazal/agents/services/run-wake";
import type { ChatChange } from "@avazal/chat/domain/changes";
import {
  ChatAccounts,
  ChatAccountsLive,
} from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStore, ChatStoreLive } from "@avazal/chat/repositories/chat-store";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { ambientFeedback, chatConversation } from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { Probability } from "@avazal/schema/ai/probability";
import type {
  LabelAnswers,
  LabelSource,
  MessageRef,
  MessageType,
} from "@avazal/schema/ambient/classification";
import {
  DEFAULT_AMBIENT_POLICY,
  TRIGGER_SENSITIVITY,
  type TriggerSensitivity,
} from "@avazal/schema/ambient/policy";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import {
  pickOf,
  type Trigger,
  type TriggerConditions,
  type TriggerScope,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient } from "@effect/platform";
import { and, eq } from "drizzle-orm";
import { ConfigProvider, Effect, Layer } from "effect";
import { LabelStore, LabelStoreLive } from "../src/repositories/label-store";
import { PastMatchStoreLive } from "../src/repositories/past-match-store";
import { TriggerStoreLive } from "../src/repositories/trigger-store";
import { PastMatches, PastMatchesLive } from "../src/services/past-matches";
import { Triggers, TriggersLive } from "../src/services/triggers";
import { RecordedDescribeLive } from "./support/recorded-describer";
import { StoredNoticesLive } from "./support/stored-notices";

const PastMatchesTestLive = Layer.mergeAll(
  TriggersLive,
  PastMatchesLive.pipe(Layer.provide(PastMatchStoreLive))
).pipe(
  Layer.provide(StoredNoticesLive),
  Layer.provide(RecordedDescribeLive),
  Layer.provideMerge(
    Layer.mergeAll(
      TriggerStoreLive,
      LabelStoreLive,
      ChatStoreLive,
      ChatAccountsLive,
      RunStoreLive.pipe(Layer.provideMerge(RunWakeLive)),
      ConnectionsLive.pipe(
        Layer.provide(HarnessesLive),
        Layer.provide(FetchHttpClient.layer)
      )
    )
  ),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase),
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromMap(
        new Map([["AGENTS_SCRIPTED_HARNESS", "true"]])
      ).pipe(ConfigProvider.orElse(ConfigProvider.fromEnv))
    )
  )
);

const x = (value: string) => ExternalId.make(value);

const SUPPORT = x("C0SUPPORT");
const PRIVATE = x("C0PRIVATE");
const ADMIN = x("U0ADMIN");
const MEMBER = x("U0MEMBER");

const channel = (externalId: ExternalId, name: string): ChatChange => ({
  _tag: "ConversationUpserted",
  conversation: {
    externalId,
    kind: "channel",
    name,
    topic: null,
    purpose: null,
    dmMemberId: null,
    shared: "none",
    archived: false,
    readOnly: false,
    postingRestricted: false,
    threadsRestricted: false,
    tabs: [],
    huddle: null,
  },
});

const joined = (
  conversationId: ExternalId,
  memberId: ExternalId
): ChatChange => ({
  _tag: "MembershipSet",
  conversationId,
  memberId,
  state: "joined",
  at: new Date(),
});

const workspace = (slug: string) =>
  Effect.gen(function* () {
    const admin = yield* seedOrganization(slug);
    const member = yield* seedMember(admin.organizationId, `${slug}-m`);
    const accounts = yield* ChatAccounts;
    const workspaceId = yield* accounts.upsertWorkspace({
      organizationId: admin.organizationId,
      provider: "sandbox",
      externalId: x(`T0${slug}`),
      name: slug,
      domain: null,
      iconUrl: null,
      ownAppId: null,
      plan: null,
      status: "live",
    });
    for (const [person, memberExternalId] of [
      [admin, ADMIN],
      [member, MEMBER],
    ] as const) {
      yield* accounts.upsertAccount({
        organizationId: admin.organizationId,
        userId: person.userId,
        authAccountId: null,
        memberExternalId,
        scope: null,
        workspaceId,
      });
    }
    const store = yield* ChatStore;
    yield* store.apply(workspaceId, [
      channel(SUPPORT, "support"),
      channel(PRIVATE, "private"),
      joined(SUPPORT, ADMIN),
      joined(SUPPORT, MEMBER),
      joined(PRIVATE, ADMIN),
    ]);
    const rows = yield* Effect.flatMap(Database, (db) =>
      Effect.promise(() =>
        db
          .select({
            id: chatConversation.id,
            externalId: chatConversation.externalId,
          })
          .from(chatConversation)
          .where(eq(chatConversation.workspaceId, workspaceId))
      )
    );
    const idOf = (externalId: ExternalId) =>
      rows.find((row) => row.externalId === externalId)?.id ?? "";
    const labels = yield* LabelStore;
    const post = (
      where: ExternalId,
      id: string,
      text: string,
      type: MessageType,
      source: LabelSource = "jev",
      answers?: LabelAnswers
    ) =>
      Effect.gen(function* () {
        yield* store.apply(workspaceId, [
          {
            _tag: "MessageUpserted",
            conversationId: where,
            message: {
              id: x(id),
              sentAt: new Date(),
              author: { _tag: "Member", memberId: ADMIN },
              kind: "message",
              system: null,
              content: {
                blocks: [
                  { _tag: "Section", inlines: [{ _tag: "Text", text }] },
                ],
              },
              attachments: [],
              thread: null,
              editedAt: null,
              restricted: null,
              fileIds: [],
            },
          },
        ]);
        const ref: MessageRef = {
          source: "chat",
          conversationId: idOf(where),
          id,
        };
        yield* labels.insert(
          admin.organizationId,
          {
            message: ref,
            type,
            typeP: Probability.make(0.9),
            source,
            policyVersion: DEFAULT_AMBIENT_POLICY.version,
          },
          id,
          new Date(),
          answers === undefined ? undefined : { answers }
        );
        return ref;
      });
    return {
      admin,
      member,
      post,
      support: idOf(SUPPORT),
      record: (trigger: Trigger, ref: MessageRef) =>
        labels.match(
          admin.organizationId,
          ref,
          ref.id,
          [
            {
              triggerId: trigger.id,
              sensitivity: trigger.sensitivity,
              typeP: Probability.make(0.9),
              aboutP: null,
            },
          ],
          new Date()
        ),
    };
  });

const BUGS: TriggerConditions = [
  { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
];

const addTrigger = (owner: Member, scope: TriggerScope, when = BUGS) =>
  Effect.gen(function* () {
    const key = yield* (yield* Connections).connect(owner, {
      _tag: "PasteKey",
      key: "fake_secret_value_123",
      shared: true,
    });
    return yield* (yield* Triggers).create(owner, {
      name: "Bugs",
      scope,
      when: whenOf({ _tag: "Message", events: ANY, conditions: when }),
      agent: { _tag: "Connected", connectionId: key.id, targetId: "demo" },
      prompt: "Find the cause.",
    });
  });

const matchesFor = (
  viewer: Member,
  when: TriggerConditions,
  triggerId?: Trigger["id"],
  sensitivity?: TriggerSensitivity
) =>
  Effect.flatMap(PastMatches, (matches) =>
    matches.list(viewer, {
      when,
      fitsPrompt: false,
      ...(triggerId === undefined ? {} : { triggerId }),
      ...(sensitivity === undefined ? {} : { sensitivity }),
    })
  ).pipe(Effect.map((found) => found.map(({ message }) => message.id)));

const tagOf = <A, E extends { readonly _tag: string }, R>(
  effect: Effect.Effect<A, E, R>
) => Effect.map(Effect.flip(effect), (error) => error._tag);

it.live(PastMatchesTestLive, 60_000)("past matches", (it) => {
  it.effect(
    "a draft runs the matcher over readable labels and fallback never matches",
    () =>
      Effect.gen(function* () {
        const { admin, member, post, support } = yield* workspace("pm-draft");
        yield* post(SUPPORT, "1.1", "Checkout fails for EU cards", "bug");
        yield* post(SUPPORT, "1.2", "Where is the runbook?", "question");
        yield* post(SUPPORT, "1.3", "Export hangs at 90%", "bug", "fallback");
        yield* post(PRIVATE, "1.4", "Invoices show old totals", "bug");

        expect(yield* matchesFor(admin, BUGS)).toEqual(["1.4", "1.1"]);
        expect(yield* matchesFor(member, BUGS)).toEqual(["1.1"]);
        expect(
          yield* matchesFor(admin, [
            ...BUGS,
            { fieldId: "where", op: { _tag: "Is", values: [support] } },
          ])
        ).toEqual(["1.1"]);

        const [first] = yield* Effect.flatMap(PastMatches, (matches) =>
          matches.list(member, { when: BUGS, fitsPrompt: false })
        );
        expect(first).toMatchObject({
          excerpt: "Checkout fails for EU cards",
          senderId: ADMIN,
        });
      })
  );

  it.effect(
    "a saved trigger reads its recorded matches until its conditions change",
    () =>
      Effect.gen(function* () {
        const { admin, post, record } = yield* workspace("pm-saved");
        const bug = yield* post(SUPPORT, "2.1", "Checkout fails", "bug");
        yield* post(SUPPORT, "2.2", "Refunds fire twice", "bug");
        const trigger = yield* addTrigger(admin, "team");
        yield* record(trigger, bug);

        expect(yield* matchesFor(admin, BUGS, trigger.id)).toEqual(["2.1"]);
        expect(
          yield* matchesFor(
            admin,
            [
              {
                fieldId: "type",
                op: { _tag: "Is", values: ["bug", "question"] },
              },
            ],
            trigger.id
          )
        ).toEqual(["2.2", "2.1"]);
      })
  );

  it.effect("Not a match records feedback once and hides the message", () =>
    Effect.gen(function* () {
      const { admin, member, post, record } = yield* workspace("pm-miss");
      const bug = yield* post(SUPPORT, "3.1", "Checkout fails", "bug");
      const trigger = yield* addTrigger(admin, "team");
      yield* record(trigger, bug);
      const matches = yield* PastMatches;

      yield* matches.miss(member, trigger.id, bug);
      yield* matches.miss(member, trigger.id, bug);

      const feedback = yield* Effect.flatMap(Database, (db) =>
        Effect.promise(() =>
          db
            .select()
            .from(ambientFeedback)
            .where(
              and(
                eq(ambientFeedback.organizationId, admin.organizationId),
                eq(ambientFeedback.triggerId, trigger.id)
              )
            )
        )
      );
      expect(
        feedback.map(({ kind, messageId, userId }) => [kind, messageId, userId])
      ).toEqual([["not_a_match", "3.1", member.userId]]);
      expect(yield* matchesFor(admin, BUGS, trigger.id)).toEqual([]);
      expect(yield* matchesFor(admin, BUGS)).toEqual(["3.1"]);

      const personal = yield* addTrigger(admin, "personal");
      expect(yield* tagOf(matches.miss(member, personal.id, bug))).toBe(
        "TriggerNotFound"
      );
      expect(yield* tagOf(matchesFor(member, BUGS, personal.id))).toBe(
        "TriggerNotFound"
      );
    })
  );

  it.effect(
    "each level counts the past messages it would have matched from stored scores",
    () =>
      Effect.gen(function* () {
        const { admin, post } = yield* workspace("pm-levels");
        const { strict, standard, relaxed } = TRIGGER_SENSITIVITY;
        const scored = (id: string, bug: number) =>
          post(SUPPORT, id, `Report ${id}`, "bug", "jev", {
            messageType: {
              bug: Probability.make(bug),
              other: Probability.make(1 - bug),
            },
            about: {},
          });
        yield* scored("4.1", strict.type);
        yield* scored("4.2", (standard.type + strict.type) / 2);
        yield* scored("4.3", relaxed.type);
        yield* scored("4.4", 0.5);
        const matches = yield* PastMatches;

        expect(
          yield* matches.levels(admin, { when: BUGS, fitsPrompt: false })
        ).toEqual({
          strict: 1,
          standard: 3,
          relaxed: 3,
          unscored: 0,
        });
        expect(yield* matchesFor(admin, BUGS)).toEqual(["4.3", "4.2", "4.1"]);
        const saved = yield* addTrigger(admin, "team");
        expect(yield* matchesFor(admin, BUGS, saved.id, "strict")).toEqual([
          "4.1",
        ]);
      })
  );

  it.effect(
    "a topic with no stored score is counted as unscored, never as a match",
    () =>
      Effect.gen(function* () {
        const { admin, post } = yield* workspace("pm-topics");
        const about = (text: string): TriggerConditions => [
          { fieldId: "about", op: { _tag: "Contains", text } },
        ];
        const checkout = yield* addTrigger(admin, "team", about("checkout"));
        const scored = (id: string, type: MessageType, topic: number) =>
          post(SUPPORT, id, `Message ${id}`, type, "jev", {
            messageType: { [type]: Probability.make(0.99) },
            about: { [checkout.id]: Probability.make(topic) },
          });
        yield* scored("5.1", "bug", 0.99);
        yield* scored("5.2", "other", 0.02);
        const matches = yield* PastMatches;
        const levels = (when: TriggerConditions, triggerId?: Trigger["id"]) =>
          matches.levels(admin, {
            when,
            fitsPrompt: false,
            ...(triggerId === undefined ? {} : { triggerId }),
          });

        expect(yield* levels(about("checkout"), checkout.id)).toEqual({
          strict: 1,
          standard: 1,
          relaxed: 1,
          unscored: 0,
        });
        const none = { strict: 0, standard: 0, relaxed: 0, unscored: 2 };
        expect(yield* levels(about("refunds"), checkout.id)).toEqual(none);
        expect(yield* levels(about("checkout"))).toEqual(none);
        expect(yield* matchesFor(admin, about("refunds"), checkout.id)).toEqual(
          []
        );
      })
  );

  it.effect(
    "trigger runs are visible to everyone who can see the trigger",
    () =>
      Effect.gen(function* () {
        const { admin, member } = yield* workspace("pm-runs");
        const team = yield* addTrigger(admin, "team");
        const personal = yield* addTrigger(admin, "personal");
        const runs = yield* RunStore;
        for (const trigger of [team, personal]) {
          yield* runs.createWithin(
            {
              id: `arun_${trigger.id}` as AgentRunId,
              organizationId: admin.organizationId,
              requesterUserId: admin.userId,
              connectionId: pickOf(trigger.agent)?.connectionId ?? null,
              access: "key",
              harness: "fake",
              title: `Run for ${trigger.scope}`,
              target: null,
              state: "working",
              externalId: null,
              externalUrl: null,
              source: { _tag: "Direct" },
              bound: false,
              cursor: null,
            },
            {
              cause: "message",
              limit: 20,
              since: new Date(0),
              triggerId: trigger.id,
            }
          );
        }
        const triggers = yield* Triggers;
        const titles = (viewer: Member) =>
          Effect.map(triggers.runs(viewer), (found) =>
            found.map(({ title }) => title).toSorted()
          );

        expect(yield* titles(admin)).toEqual([
          "Run for personal",
          "Run for team",
        ]);
        expect(yield* titles(member)).toEqual(["Run for team"]);
        const outsider = yield* seedOrganization("pm-runs-out");
        expect(yield* titles(outsider)).toEqual([]);
      })
  );
});
