import { expect } from "bun:test";
import { Keyring } from "@avazal/crypto/keyring";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { chatScope } from "@avazal/crypto/scope";
import { Database } from "@avazal/db/client";
import { ExternalId } from "@avazal/schema/chat-ids";
import { plainText, type RichText } from "@avazal/schema/chat-rich-text";
import { it } from "@avazal/testing/effect-test";
import { seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { sql } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import type { ChatChange, IncomingMessage } from "../src/domain/changes";
import {
  ChatAccounts,
  ChatAccountsLive,
} from "../src/repositories/chat-accounts";
import { ChatEvents, ChatEventsLive } from "../src/repositories/chat-events";
import { ChatStore, ChatStoreLive } from "../src/repositories/chat-store";
import { messageCells, messageRowId } from "../src/repositories/sealed-rows";

const Live = Layer.mergeAll(
  ChatStoreLive,
  ChatAccountsLive,
  ChatEventsLive
).pipe(
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const x = (value: string) => ExternalId.make(value);
const ME = x("U0ME");
const CHANNEL = x("C0ENG");
const SECRET = x("C0SECRET");

const text = (value: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
});

const message = (
  id: string,
  content: string,
  extra: Partial<IncomingMessage> = {}
): IncomingMessage => ({
  id: x(id),
  sentAt: new Date(Number(id) * 1000),
  author: { _tag: "Member", memberId: x("U0MAYA") },
  kind: "message",
  system: null,
  content: text(content),
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  fileIds: [],
  ...extra,
});

const upsert = (
  incoming: IncomingMessage,
  conversationId = CHANNEL
): ChatChange => ({
  _tag: "MessageUpserted",
  conversationId,
  message: incoming,
});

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

const joined = (conversationId: ExternalId): ChatChange => ({
  _tag: "MembershipSet",
  conversationId,
  memberId: ME,
  state: "joined",
  at: new Date(0),
});

const setUp = (slug: string) =>
  Effect.gen(function* () {
    const owner = yield* seedOrganization(slug);
    const accounts = yield* ChatAccounts;
    const workspaceId = yield* accounts.upsertWorkspace({
      organizationId: owner.organizationId,
      provider: "sandbox",
      externalId: x(`T0${slug}`),
      name: slug,
      domain: null,
      iconUrl: null,
      ownAppId: null,
      plan: null,
      status: "live",
    });
    yield* accounts.upsertAccount({
      workspaceId,
      organizationId: owner.organizationId,
      userId: owner.userId,
      authAccountId: null,
      memberExternalId: ME,
      scope: null,
      status: "active",
    });
    const store = yield* ChatStore;
    const apply = (changes: readonly ChatChange[]) =>
      store.apply(workspaceId, changes);
    yield* apply([channel(CHANNEL, "eng"), joined(CHANNEL)]);
    return { owner, workspaceId, apply };
  });

interface StoredMessage {
  readonly content: Uint8Array;
  readonly conversation_id: string;
  readonly external_id: string;
  readonly [column: string]: unknown;
}

const snapshot = (workspaceId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const keys = yield* (yield* Keyring).forScope(chatScope(workspaceId));
    const { messages, mentions, reactions } = yield* Effect.promise(
      async () => ({
        messages: await db.execute<StoredMessage>(
          sql`SELECT conversation_id, external_id, sent_at, author_external_id, kind, content, thread_root_id, reply_count, reply_member_ids, latest_reply_at, edited_at, deleted_at FROM chat_messages WHERE workspace_id = ${workspaceId} ORDER BY conversation_id, external_id`
        ),
        mentions: await db.execute(
          sql`SELECT message_id, target FROM chat_mentions WHERE workspace_id = ${workspaceId} ORDER BY message_id, target`
        ),
        reactions: await db.execute(
          sql`SELECT message_id, emoji, member_external_id FROM chat_reactions WHERE workspace_id = ${workspaceId} ORDER BY message_id, emoji, member_external_id`
        ),
      })
    );
    return {
      messages: messages.rows.map(({ conversation_id, content, ...row }) => {
        const opened = messageCells.openSome(
          keys,
          messageRowId({
            conversationId: conversation_id,
            externalId: row.external_id,
          }),
          { content }
        ).content;
        return { ...row, content: opened, plain_text: plainText(opened) };
      }),
      mentions: mentions.rows,
      reactions: reactions.rows,
    };
  });

const permutations = <A>(items: readonly A[]): readonly (readonly A[])[] =>
  items.length <= 1
    ? [items]
    : items.flatMap((item, index) =>
        permutations([...items.slice(0, index), ...items.slice(index + 1)]).map(
          (rest) => [item, ...rest]
        )
      );

const v1 = upsert(
  message("100", "first draft", {
    content: {
      blocks: [
        {
          _tag: "Section",
          inlines: [{ _tag: "MemberMention", memberId: ME }],
        },
      ],
    },
  })
);
const v2 = upsert(message("100", "edited", { editedAt: new Date(150_000) }));
const removed: ChatChange = {
  _tag: "MessageDeleted",
  conversationId: CHANNEL,
  messageId: x("100"),
  deletedAt: new Date(200_000),
};

it.layer(Live)("chat store", (it) => {
  it.effect(
    "a pin survives upserts that do not know about pins; delete unpins",
    () =>
      Effect.gen(function* () {
        const { workspaceId, apply } = yield* setUp("pins");
        const pinned = (pinnedNow: boolean): ChatChange => ({
          _tag: "MessagePinned",
          conversationId: CHANNEL,
          messageId: x("100"),
          pinned: pinnedNow,
        });
        const pins = () =>
          Effect.flatMap(Database, (db) =>
            Effect.promise(async () => {
              const result = await db.execute(
                sql`SELECT external_id, is_pinned FROM chat_messages WHERE workspace_id = ${workspaceId} ORDER BY external_id`
              );
              return result.rows;
            })
          );
        yield* apply([upsert(message("100", "pin me"))]);
        yield* apply([pinned(true)]);
        yield* apply([v2]);
        const afterEdit = yield* pins();
        yield* apply([
          upsert(
            message("100", "edited", {
              editedAt: new Date(150_000),
              pinned: false,
            })
          ),
        ]);
        const afterHistory = yield* pins();
        yield* apply([pinned(true), removed]);
        expect([afterEdit, afterHistory, yield* pins()]).toEqual([
          [{ external_id: "100", is_pinned: true }],
          [{ external_id: "100", is_pinned: false }],
          [{ external_id: "100", is_pinned: false }],
        ]);
      })
  );

  it.effect("replaying the same changes leaves the same rows", () =>
    Effect.gen(function* () {
      const { workspaceId, apply } = yield* setUp("replay");
      const batch = [
        v1,
        upsert(message("101", "second")),
        {
          _tag: "ReactionAdded",
          conversationId: CHANNEL,
          messageId: x("101"),
          emoji: "eyes",
          memberId: ME,
        } satisfies ChatChange,
      ];
      yield* apply(batch);
      const once = yield* snapshot(workspaceId);
      yield* apply(batch);
      expect(yield* snapshot(workspaceId)).toEqual(once);
      expect(once.reactions).toEqual([
        { message_id: "101", emoji: "eyes", member_external_id: "U0ME" },
      ]);
      expect(once.mentions).toEqual([{ message_id: "100", target: "U0ME" }]);
    })
  );

  it.effect(
    "an unchanged resync keeps the sealed body; a changed body at the same version is written",
    () =>
      Effect.gen(function* () {
        const { workspaceId, apply } = yield* setUp("resync");
        const sealedBody = () =>
          Effect.flatMap(Database, (db) =>
            Effect.promise(async () => {
              const result = await db.execute<{ content: Uint8Array }>(
                sql`SELECT content FROM chat_messages WHERE workspace_id = ${workspaceId}`
              );
              return result.rows.map((row) =>
                Buffer.from(row.content).toString("hex")
              );
            })
          );
        yield* apply([upsert(message("100", "hello"))]);
        const first = yield* sealedBody();
        yield* apply([upsert(message("100", "hello"))]);
        const resynced = yield* sealedBody();
        yield* apply([upsert(message("100", "unfurled"))]);
        const changed = yield* sealedBody();
        const opened = yield* snapshot(workspaceId);
        expect(resynced).toEqual(first);
        expect(changed).not.toEqual(first);
        expect(opened.messages.map((row) => row.plain_text)).toEqual([
          "unfurled",
        ]);
      })
  );

  it.effect("upsert, edit and delete converge in every order", () =>
    Effect.gen(function* () {
      const results = yield* Effect.forEach(
        permutations([v1, v2, removed]),
        (order, index) =>
          Effect.gen(function* () {
            const { workspaceId, apply } = yield* setUp(`order${index}`);
            for (const change of order) {
              yield* apply([change]);
            }
            return yield* snapshot(workspaceId);
          })
      );
      const [first] = results;
      for (const result of results) {
        expect(result).toEqual(first);
      }
      expect(first?.messages).toEqual([
        expect.objectContaining({
          external_id: "100",
          plain_text: "",
          content: { blocks: [] },
          edited_at: null,
          deleted_at: "1970-01-01 00:03:20+00",
          sent_at: "1970-01-01 00:01:40+00",
        }),
      ]);
      expect(first?.mentions).toEqual([]);
    })
  );

  it.effect("an older version never overwrites a newer edit", () =>
    Effect.gen(function* () {
      const { workspaceId, apply } = yield* setUp("forward");
      yield* apply([v2]);
      yield* apply([v1]);
      const rows = yield* snapshot(workspaceId);
      expect(rows.messages.map((row) => row.plain_text)).toEqual(["edited"]);
      expect(rows.mentions).toEqual([]);
    })
  );

  it.effect("thread metadata only moves forward", () =>
    Effect.gen(function* () {
      const { workspaceId, apply } = yield* setUp("thread");
      const thread = (replyCount: number, latest: number) =>
        upsert(
          message("300", "root", {
            thread: {
              rootId: x("300"),
              replyCount,
              replyMemberIds: [x("U0MAYA")],
              latestReplyAt: new Date(latest * 1000),
              broadcast: false,
              locked: false,
            },
          })
        );
      yield* apply([thread(3, 330)]);
      yield* apply([thread(1, 310)]);
      const rows = yield* snapshot(workspaceId);
      expect(rows.messages).toEqual([
        expect.objectContaining({
          reply_count: 3,
          latest_reply_at: "1970-01-01 00:05:30+00",
        }),
      ]);
    })
  );

  it.effect("reactions on a deleted message are dropped", () =>
    Effect.gen(function* () {
      const { workspaceId, apply } = yield* setUp("tombstone");
      yield* apply([upsert(message("400", "hello")), removed]);
      yield* apply([
        { ...removed, messageId: x("400") },
        {
          _tag: "ReactionsReplaced",
          conversationId: CHANNEL,
          messageId: x("400"),
          reactions: [{ emoji: "tada", memberIds: [ME] }],
        },
      ]);
      expect((yield* snapshot(workspaceId)).reactions).toEqual([]);
    })
  );

  it.effect("read cursors move forward unless rewound", () =>
    Effect.gen(function* () {
      const { workspaceId, apply } = yield* setUp("cursor");
      const read = (id: string, rewind: boolean): ChatChange => ({
        _tag: "ReadCursorSet",
        conversationId: CHANNEL,
        memberId: ME,
        messageId: x(id),
        at: new Date(Number(id) * 1000),
        rewind,
      });
      const cursor = Effect.flatMap(Database, (db) =>
        Effect.promise(() =>
          db.execute<{ last_read_message_id: string }>(
            sql`SELECT last_read_message_id FROM chat_memberships WHERE workspace_id = ${workspaceId}`
          )
        )
      ).pipe(Effect.map((result) => result.rows[0]?.last_read_message_id));
      yield* apply([read("500", false)]);
      yield* apply([read("450", false)]);
      expect(yield* cursor).toBe("500");
      yield* apply([read("450", true)]);
      expect(yield* cursor).toBe("450");
    })
  );

  it.effect("the feed hides conversations the account is not in", () =>
    Effect.gen(function* () {
      const { owner, workspaceId, apply } = yield* setUp("feed");
      yield* apply([
        channel(SECRET, "secret"),
        upsert(message("600", "visible")),
        upsert(message("601", "hidden"), SECRET),
      ]);
      const events = yield* (yield* ChatEvents).list(owner, workspaceId, 0);
      const tags = Option.getOrThrow(events).map((stored) => ({
        seq: stored.seq,
        tag: stored.event._tag,
      }));
      expect(tags).toEqual([
        { seq: 1, tag: "conversation.changed" },
        { seq: 2, tag: "membership.changed" },
        { seq: 4, tag: "message.upserted" },
      ]);
    })
  );

  it.effect("leaving the last membership removes the conversation", () =>
    Effect.gen(function* () {
      const { workspaceId, apply } = yield* setUp("leave");
      yield* apply([upsert(message("700", "bye"))]);
      yield* apply([
        {
          _tag: "MembershipSet",
          conversationId: CHANNEL,
          memberId: ME,
          state: "left",
          at: new Date(800_000),
        },
      ]);
      const db = yield* Database;
      const left = yield* Effect.promise(() =>
        db.execute<{ n: number }>(
          sql`SELECT (SELECT count(*)::int FROM chat_conversations WHERE workspace_id = ${workspaceId}) + (SELECT count(*)::int FROM chat_messages WHERE workspace_id = ${workspaceId}) AS n`
        )
      );
      expect(left.rows[0]?.n).toBe(0);
    })
  );
});
