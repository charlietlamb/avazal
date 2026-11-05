import { expect } from "bun:test";
import type { ChatChange } from "@avazal/chat/changes";
import { ChatStore } from "@avazal/chat/chat-store";
import { joinedMembership } from "@avazal/chat/membership";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMembership,
  chatWorkspace,
} from "@avazal/db/schema";
import type { SharedState } from "@avazal/schema/chat";
import {
  ChatAccountId,
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { SLACK_PROVIDER_ID } from "@avazal/slack/wire";
import { type Envelope, SlackFake } from "@avazal/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/slack-fake/default-workspace";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Clock, Effect, Fiber, Schema } from "effect";
import { ChatSync } from "../src/services/chat-sync";
import { ChatIngest } from "../src/services/ingest";
import { connect, drainJobs, harness, signed } from "./harness";

const { alice, bob, general } = DEFAULT_WORKSPACE;
const PARTNER_TEAM = "T0PARTNER";
const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);
const toAccountId = Schema.decodeUnknownSync(ChatAccountId);
const toConversationId = Schema.decodeUnknownSync(ConversationId);

const deliver = (envelope: Envelope) =>
  Effect.gen(function* () {
    yield* (yield* ChatIngest).receive(
      SLACK_PROVIDER_ID,
      signed(envelope, yield* Clock.currentTimeMillis),
      { trusted: false }
    );
    yield* drainJobs();
  });

const channels = (slug: string) => ({
  unjoinedPublic: `C0${slug}PUB`,
  unjoinedShared: `C0${slug}EXT`,
  joinedShared: `C0${slug}JEXT`,
});

const seedChannels = (slug: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const ids = channels(slug);
    yield* fake.addConversation({
      id: ids.unjoinedPublic,
      kind: "public_channel",
      name: `${slug}-public`,
      members: [bob],
    });
    yield* fake.addConversation({
      id: ids.unjoinedShared,
      kind: "public_channel",
      name: `${slug}-partner`,
      members: [bob],
      externalHost: PARTNER_TEAM,
    });
    yield* fake.addConversation({
      id: ids.joinedShared,
      kind: "public_channel",
      name: `${slug}-partner-joined`,
      members: [alice, bob],
      externalHost: PARTNER_TEAM,
    });
    return ids;
  });

const connected = (slug: string) =>
  Effect.gen(function* () {
    const ids = yield* seedChannels(slug);
    const linked = yield* connect(`membership_${slug}`, alice);
    yield* drainJobs();
    const db = yield* Database;
    const [workspace] = yield* Effect.promise(() =>
      db
        .select({ id: chatWorkspace.id })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.organizationId, linked.organizationId))
    );
    if (workspace === undefined) {
      return yield* Effect.dieMessage("workspace missing");
    }
    return {
      ids,
      accountId: toAccountId(linked.accountId),
      workspaceId: toWorkspaceId(workspace.id),
    };
  });

const membershipOf = (accountId: ChatAccountId, externalId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          conversationId: chatConversation.id,
          leftAt: chatMembership.leftAt,
          preview: chatMembership.preview,
        })
        .from(chatMembership)
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatMembership.conversationId)
        )
        .where(
          and(
            eq(chatMembership.accountId, accountId),
            eq(chatConversation.externalId, externalId)
          )
        )
    )
  );

const joinedIn = (accountId: ChatAccountId, externalId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: chatMembership.conversationId })
        .from(chatMembership)
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatMembership.conversationId)
        )
        .where(
          and(
            eq(chatMembership.accountId, accountId),
            eq(chatConversation.externalId, externalId),
            joinedMembership
          )
        )
    )
  ).pipe(Effect.map((rows) => rows.length > 0));

const conversationIdOf = (externalId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: chatConversation.id })
        .from(chatConversation)
        .where(eq(chatConversation.externalId, externalId))
    )
  ).pipe(Effect.map(([row]) => row?.id ?? null));

const upserted = (externalId: string, shared: SharedState): ChatChange => ({
  _tag: "ConversationUpserted",
  conversation: {
    externalId: ExternalId.make(externalId),
    kind: "channel",
    name: externalId.toLowerCase(),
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
});

const forgeStaleMembership = (
  workspaceId: ChatWorkspaceId,
  externalId: string,
  shared: SharedState
) =>
  Effect.gen(function* () {
    const at = new Date(yield* Clock.currentTimeMillis);
    yield* (yield* ChatStore).apply(workspaceId, [
      upserted(externalId, shared),
      {
        _tag: "MembershipSet",
        conversationId: ExternalId.make(externalId),
        memberId: ExternalId.make(alice),
        state: "joined",
        at,
      },
    ]);
  });

it.live(harness(true), 60_000)("chat membership truth", (it) => {
  it.effect(
    "a sync joins the shared channel the user is in and nothing they are not",
    () =>
      Effect.gen(function* () {
        const { ids, accountId } = yield* connected("SYNC");
        expect(yield* joinedIn(accountId, general)).toBe(true);
        expect(yield* joinedIn(accountId, ids.joinedShared)).toBe(true);
        expect(yield* joinedIn(accountId, ids.unjoinedShared)).toBe(false);
        expect(yield* joinedIn(accountId, ids.unjoinedPublic)).toBe(false);
      })
  );

  it.effect(
    "a stale shared membership Slack denies is left on the next read refresh",
    () =>
      Effect.gen(function* () {
        const { ids, accountId, workspaceId } = yield* connected("READ");
        yield* forgeStaleMembership(
          workspaceId,
          ids.unjoinedShared,
          "external"
        );
        expect(yield* joinedIn(accountId, ids.unjoinedShared)).toBe(true);
        const conversationId = yield* conversationIdOf(ids.unjoinedShared);
        if (conversationId === null) {
          return yield* Effect.dieMessage("forged conversation missing");
        }

        yield* (yield* ChatSync).handle({
          _tag: "ChatRefreshReads",
          accountId,
          conversationIds: [toConversationId(conversationId)],
        });

        expect(yield* joinedIn(accountId, ids.unjoinedShared)).toBe(false);
        expect(yield* joinedIn(accountId, ids.joinedShared)).toBe(true);
      })
  );

  it.effect(
    "the membership pass heals every stale row without a reconnect",
    () =>
      Effect.gen(function* () {
        const { ids, accountId, workspaceId } = yield* connected("PASS");
        yield* forgeStaleMembership(
          workspaceId,
          ids.unjoinedShared,
          "external"
        );
        yield* forgeStaleMembership(workspaceId, ids.unjoinedPublic, "none");

        yield* (yield* ChatSync).handle({
          _tag: "ChatSyncMemberships",
          workspaceId,
          accountId,
        });

        expect(yield* joinedIn(accountId, ids.unjoinedShared)).toBe(false);
        expect(yield* joinedIn(accountId, ids.unjoinedPublic)).toBe(false);
        expect(yield* joinedIn(accountId, ids.joinedShared)).toBe(true);
        expect(yield* joinedIn(accountId, general)).toBe(true);
      })
  );

  it.effect(
    "a join that lands while the membership pass is listing is kept",
    () =>
      Effect.gen(function* () {
        const { ids, accountId, workspaceId } = yield* connected("RACE");
        const fake = yield* SlackFake;
        yield* fake.setLatency("600 millis");
        const pass = yield* Effect.fork(
          (yield* ChatSync).handle({
            _tag: "ChatSyncMemberships",
            workspaceId,
            accountId,
          })
        );
        yield* Effect.sleep("200 millis");
        yield* forgeStaleMembership(workspaceId, ids.unjoinedPublic, "none");
        yield* Fiber.join(pass).pipe(Effect.ensuring(fake.setLatency(0)));

        expect(yield* joinedIn(accountId, ids.unjoinedPublic)).toBe(true);
        expect(yield* joinedIn(accountId, general)).toBe(true);
      })
  );

  it.effect(
    "a read-only preview survives Slack saying the user is not a member",
    () =>
      Effect.gen(function* () {
        const { ids, accountId, workspaceId } = yield* connected("PREV");
        yield* (yield* ChatStore).apply(workspaceId, [
          upserted(ids.unjoinedPublic, "none"),
        ]);
        const conversationId = yield* conversationIdOf(ids.unjoinedPublic);
        if (conversationId === null) {
          return yield* Effect.dieMessage("preview conversation missing");
        }
        const db = yield* Database;
        const [workspace] = yield* Effect.promise(() =>
          db
            .select({ organizationId: chatWorkspace.organizationId })
            .from(chatWorkspace)
            .where(eq(chatWorkspace.id, workspaceId))
        );
        yield* Effect.promise(() =>
          db.insert(chatMembership).values({
            accountId,
            conversationId,
            organizationId: workspace?.organizationId ?? "",
            preview: true,
          })
        );
        const sync = yield* ChatSync;

        yield* sync.handle({
          _tag: "ChatRefreshReads",
          accountId,
          conversationIds: [toConversationId(conversationId)],
        });
        yield* sync.handle({
          _tag: "ChatSyncMemberships",
          workspaceId,
          accountId,
        });

        expect(yield* membershipOf(accountId, ids.unjoinedPublic)).toEqual([
          { conversationId, leftAt: null, preview: true },
        ]);
        expect(yield* joinedIn(accountId, ids.unjoinedPublic)).toBe(false);
      })
  );

  it.effect(
    "storing an unjoined channel for browse keeps it and adds no membership",
    () =>
      Effect.gen(function* () {
        const { ids, accountId, workspaceId } = yield* connected("BROWSE");
        const at = new Date(yield* Clock.currentTimeMillis);
        yield* (yield* ChatStore).apply(workspaceId, [
          upserted(ids.unjoinedShared, "external"),
          {
            _tag: "MembershipSet",
            conversationId: ExternalId.make(ids.unjoinedShared),
            memberId: ExternalId.make(alice),
            state: "left",
            at,
          },
        ]);

        expect(yield* conversationIdOf(ids.unjoinedShared)).not.toBeNull();
        expect(yield* membershipOf(accountId, ids.unjoinedShared)).toEqual([]);
      })
  );

  it.effect("joining and leaving a shared channel apply straight away", () =>
    Effect.gen(function* () {
      const { ids, accountId } = yield* connected("LIVE");
      const fake = yield* SlackFake;
      yield* fake.setAutoEvents(false);

      yield* deliver(
        yield* fake.join({ channel: ids.unjoinedShared, user: alice })
      );
      expect(yield* joinedIn(accountId, ids.unjoinedShared)).toBe(true);

      yield* deliver(
        yield* fake.leave({ channel: ids.unjoinedShared, user: alice })
      );
      yield* fake.setAutoEvents(true);
      expect(yield* joinedIn(accountId, ids.unjoinedShared)).toBe(false);
    })
  );
});
