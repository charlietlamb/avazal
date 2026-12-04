import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatConversation } from "@avazal/db/schema";
import { queriesSoFar } from "@avazal/db-client/database-activity";
import { type ConversationId, toConversationId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { inArray } from "drizzle-orm";
import { Effect, Option } from "effect";
import type { ChatChange } from "../src/domain/changes";
import { ChatReads } from "../src/repositories/chat-reads";
import {
  ChatTestLive,
  conversation,
  joined,
  MAYA,
  ME,
  message,
  person,
  setUpWorkspace,
  upsert,
  x,
} from "./chat-fixtures";

const BUSY = x("C0BUSY");
const QUIET = x("C0QUIET");
const DIRECT = x("D0MAYA");
const GROUP = x("G0GROUP");
const OUTSIDE = x("C0OUTSIDE");
const DAN = x("U0DAN");

const inThread = (rootId: string) => ({
  thread: {
    rootId: x(rootId),
    replyCount: 2,
    replyMemberIds: [DAN],
    latestReplyAt: null,
    broadcast: false,
    locked: false,
  },
});

const busy: ChatChange[] = Array.from({ length: 60 }, (_, index) =>
  upsert(message(String(1000 + index), `busy ${index}`), BUSY)
);

const seed = (slug: string) =>
  Effect.gen(function* () {
    const setup = yield* setUpWorkspace(slug);
    yield* setup.apply([
      person("U0MAYA", "Maya"),
      person("U0DAN", "Dan"),
      conversation(BUSY),
      conversation(QUIET),
      conversation(DIRECT, { kind: "dm", dmMemberId: MAYA }),
      conversation(GROUP, { kind: "group", name: null }),
      conversation(OUTSIDE),
      ...[BUSY, QUIET, DIRECT, GROUP].map(joined),
      {
        _tag: "ConversationMembersSet",
        conversationId: GROUP,
        memberIds: [ME, MAYA, DAN],
      },
      ...busy,
      upsert(message("2000", "root"), QUIET),
      upsert(
        message("2001", "first", {
          ...inThread("2000"),
          author: { _tag: "Member", memberId: DAN },
        }),
        QUIET
      ),
      upsert(message("2002", "second", inThread("2000")), QUIET),
      {
        _tag: "ReactionAdded",
        conversationId: QUIET,
        messageId: x("2000"),
        emoji: "tada",
        memberId: DAN,
        at: new Date(0),
      },
      upsert(message("3000", "hello"), DIRECT),
      upsert(message("4000", "group hello"), GROUP),
      upsert(message("5000", "not mine"), OUTSIDE),
    ]);
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({
          id: chatConversation.id,
          externalId: chatConversation.externalId,
        })
        .from(chatConversation)
        .where(
          inArray(chatConversation.externalId, [
            BUSY,
            QUIET,
            DIRECT,
            GROUP,
            OUTSIDE,
          ])
        )
    );
    const idOf = new Map(
      rows.map((row) => [row.externalId, toConversationId(row.id)])
    );
    const id = (externalId: string) => idOf.get(externalId) as ConversationId;
    return { ...setup, id };
  });

const counted = <A, E, R>(work: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const before = yield* queriesSoFar;
    const result = yield* work;
    return { result, queries: (yield* queriesSoFar) - before };
  });

it.layer(ChatTestLive)("batch reads", (it) => {
  it.effect("pages match the single conversation reads", () =>
    Effect.gen(function* () {
      const setup = yield* seed("batch_pages");
      const reads = yield* ChatReads;
      const ids = [BUSY, OUTSIDE, QUIET, DIRECT, GROUP, BUSY].map(setup.id);
      const batch = yield* reads.pages(setup.owner, setup.workspaceId, ids);
      const singles = yield* Effect.forEach(ids, (id) =>
        reads.messages(setup.owner, id, {})
      );
      expect(batch).toEqual(singles.flatMap(Option.toArray));
      expect(batch.map((page) => page.conversation.externalId)).toEqual([
        BUSY,
        QUIET,
        DIRECT,
        GROUP,
        BUSY,
      ]);
      expect(batch[0]?.hasOlder).toBe(true);
      expect(batch[3]?.conversation.name).not.toBeNull();
    })
  );

  it.effect("pages cost the same queries for few or many conversations", () =>
    Effect.gen(function* () {
      const setup = yield* seed("batch_page_queries");
      const reads = yield* ChatReads;
      const few = yield* counted(
        reads.pages(
          setup.owner,
          setup.workspaceId,
          [QUIET, GROUP].map(setup.id)
        )
      );
      const many = yield* counted(
        reads.pages(
          setup.owner,
          setup.workspaceId,
          [GROUP, BUSY, QUIET, DIRECT].map(setup.id)
        )
      );
      expect(many.result).toHaveLength(4);
      expect(many.queries).toBe(few.queries);
    })
  );

  it.effect("thread pages match the single thread reads", () =>
    Effect.gen(function* () {
      const setup = yield* seed("batch_threads");
      const reads = yield* ChatReads;
      const refs = [
        { conversationId: setup.id(QUIET), rootId: x("2000") },
        { conversationId: setup.id(QUIET), rootId: x("9999") },
        { conversationId: setup.id(OUTSIDE), rootId: x("5000") },
        { conversationId: setup.id(BUSY), rootId: x("1000") },
        { conversationId: setup.id(QUIET), rootId: x("2000") },
      ];
      const batch = yield* reads.threadPages(
        setup.owner,
        setup.workspaceId,
        refs
      );
      const singles = yield* Effect.forEach(refs, (ref) =>
        reads.replies(setup.owner, ref.conversationId, ref.rootId)
      );
      expect(batch).toEqual(singles.flatMap(Option.toArray));
      expect(
        batch.map((page) => [
          page.root.id,
          page.replies.map((reply) => reply.id),
          page.members.length,
        ])
      ).toEqual([
        [x("2000"), [x("2001"), x("2002")], 2],
        [x("1000"), [], 1],
        [x("2000"), [x("2001"), x("2002")], 2],
      ]);
    })
  );

  it.effect("thread pages cost the same queries for one or many threads", () =>
    Effect.gen(function* () {
      const setup = yield* seed("batch_thread_queries");
      const reads = yield* ChatReads;
      const quiet = { conversationId: setup.id(QUIET), rootId: x("2000") };
      const one = yield* counted(
        reads.threadPages(setup.owner, setup.workspaceId, [quiet])
      );
      const many = yield* counted(
        reads.threadPages(setup.owner, setup.workspaceId, [
          quiet,
          { conversationId: setup.id(BUSY), rootId: x("1000") },
          { conversationId: setup.id(DIRECT), rootId: x("3000") },
        ])
      );
      expect(many.result).toHaveLength(3);
      expect(many.queries).toBe(one.queries);
    })
  );
});
