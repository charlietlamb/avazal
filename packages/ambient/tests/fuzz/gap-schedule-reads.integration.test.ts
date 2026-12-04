import { expect } from "bun:test";
import { Connections } from "@avazal/agents/repositories/connections";
import type { ChatChange } from "@avazal/chat/domain/changes";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { Database } from "@avazal/db/client";
import { chatConversation } from "@avazal/db/schema";
import {
  readsOf,
  type TriggerDraft,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { TriggerRostersLive } from "../../src/repositories/trigger-rosters";
import { Triggers, TriggersLive } from "../../src/services/triggers";
import { EffectsTestLive, team, x } from "../support/effects-harness";
import { RecordedDescribeLive } from "../support/recorded-describer";
import { liveScope } from "./integrity-live-scope";

const OWNER = x("U0OWNER");
const MAYA = x("U0MAYA");

const ScheduleReadsLive = TriggersLive.pipe(
  Layer.provide(RecordedDescribeLive),
  Layer.provide(TriggerRostersLive),
  Layer.provideMerge(EffectsTestLive)
);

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

const privateRoom = (
  name: string,
  members: readonly ExternalId[]
): ChatChange[] => {
  const externalId = x(`C0${name.toUpperCase()}`);
  return [
    {
      _tag: "ConversationUpserted",
      conversation: {
        externalId,
        kind: "private",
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
    },
    ...members.map(
      (memberId): ChatChange => ({
        _tag: "MembershipSet",
        conversationId: externalId,
        memberId,
        state: "joined",
        at: new Date(0),
      })
    ),
    {
      _tag: "ConversationMembersSet",
      conversationId: externalId,
      memberIds: members,
    },
  ];
};

const conversationIds = (workspaceId: ChatWorkspaceId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: chatConversation.id, name: chatConversation.externalId })
        .from(chatConversation)
        .where(eq(chatConversation.workspaceId, workspaceId))
    )
  ).pipe(
    Effect.map(
      (rows) => (name: string) =>
        rows.find((row) => row.name === `C0${name.toUpperCase()}`)
          ?.id as ConversationId
    )
  );

const world = (slug: string) =>
  Effect.gen(function* () {
    const { owner, workspaceId } = yield* team(slug);
    yield* (yield* ChatStore).apply(workspaceId, [
      person(OWNER),
      person(MAYA),
      ...privateRoom("tasks", [OWNER, MAYA]),
      ...privateRoom("triage", [MAYA]),
    ]);
    const key = yield* Effect.flatMap(Connections, (keys) =>
      keys.connect(owner, {
        _tag: "PasteKey",
        key: "fake_secret_value_123",
        shared: true,
      })
    );
    const conversationNamed = yield* conversationIds(workspaceId);
    const readingOn = (...reads: ConversationId[]): TriggerDraft => ({
      name: "Morning digest",
      scope: "team",
      when: whenOf({ _tag: "Schedule", days: ["monday"], at: "09:00", reads }),
      agent: { _tag: "Connected", connectionId: key.id, targetId: "demo" },
      prompt: "Summarise the day.",
    });
    return { conversationNamed, owner, readingOn };
  });

liveScope(ScheduleReadsLive, 90_000)(
  "a schedule's reads are checked when it is saved",
  (it) => {
    it.effect(
      "RD-10 control: a schedule that reads a private channel its owner is in saves",
      () =>
        Effect.gen(function* () {
          const { conversationNamed, owner, readingOn } =
            yield* world("gap-rd10-ok");
          const saved = yield* Effect.flatMap(Triggers, (triggers) =>
            triggers.create(owner, readingOn(conversationNamed("tasks")))
          );
          expect(saved.when.sources.map(({ _tag }) => _tag)).toEqual([
            "Schedule",
          ]);
          expect(readsOf(saved.when)).toEqual([conversationNamed("tasks")]);
        })
    );

    it.effect(
      "RD-10 a schedule whose reads names a private channel its owner isn't in is refused on create and on update, and nothing is stored",
      () =>
        Effect.gen(function* () {
          const { conversationNamed, owner, readingOn } =
            yield* world("gap-rd10-hidden");
          const triggers = yield* Triggers;
          const hidden = readingOn(conversationNamed("triage"));
          const created = yield* Effect.either(triggers.create(owner, hidden));
          expect(created._tag).toBe("Left");
          expect(yield* triggers.list(owner)).toEqual([]);

          const saved = yield* triggers.create(
            owner,
            readingOn(conversationNamed("tasks"))
          );
          const updated = yield* Effect.either(
            triggers.update(owner, saved.id, hidden)
          );
          expect(updated._tag).toBe("Left");
          expect(readsOf((yield* triggers.get(owner, saved.id)).when)).toEqual([
            conversationNamed("tasks"),
          ]);
        })
    );
  }
);
