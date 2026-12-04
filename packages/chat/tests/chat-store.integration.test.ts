import { expect } from "bun:test";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { chatMessage } from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { ExternalId } from "@avazal/schema/chat/ids";
import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import { it } from "@avazal/testing/effect-test";
import { eq, sql } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import type { ChatChange, IncomingMessage } from "../src/domain/changes";
import {
  ChatAccounts,
  ChatAccountsLive,
} from "../src/repositories/accounts/chat-accounts";
import { ChatEvents, ChatEventsLive } from "../src/repositories/chat-events";
import { ChatStore, ChatStoreLive } from "../src/repositories/chat-store";
import { loadReactions } from "../src/repositories/hydrate/hydrate-loaders";
import { ChatMessages } from "../src/repositories/sealing/sealed-tables";

const Live = Layer.mergeAll(
  ChatStoreLive,
  ChatAccountsLive,
  ChatEventsLive
).pipe(
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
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
    const sealed = yield* SealedTables;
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
    const opened = yield* sealed.open(
      ChatMessages,
      messages.rows.map(({ conversation_id, content, ...row }) => ({
        workspaceId,
        conversationId: conversation_id,
        externalId: row.external_id,
        content,
        row,
      }))
    );
    return {
      messages: opened.map(({ content, row }) => ({
        ...row,
        content,
        plain_text: plainText(content),
      })),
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
const glimpse = (
  incoming: IncomingMessage,
  conversationId = CHANNEL
): ChatChange => ({
  _tag: "MessageGlimpsed",
  conversationId,
  message: incoming,
});
const searched = glimpse(message("100", "first draft"));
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
          at: new Date(0),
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

  it.effect("a new reply moves its root's thread summary forward at once", () =>
    Effect.gen(function* () {
      const { workspaceId, apply } = yield* setUp("live-reply");
      const reply = (id: string, memberId: string) =>
        upsert(
          message(id, `reply ${id}`, {
            author: { _tag: "Member", memberId: x(memberId) },
            thread: {
              rootId: x("500"),
              replyCount: 0,
              replyMemberIds: [],
              latestReplyAt: null,
              broadcast: false,
              locked: false,
            },
          })
        );
      const root = Effect.map(snapshot(workspaceId), (rows) =>
        rows.messages.find((row) => row.external_id === "500")
      );
      yield* apply([upsert(message("500", "root"))]);
      yield* apply([reply("501", "U0DAN")]);
      yield* apply([reply("501", "U0DAN")]);
      expect(yield* root).toEqual(
        expect.objectContaining({
          thread_root_id: "500",
          reply_count: 1,
          reply_member_ids: ["U0DAN"],
          latest_reply_at: "1970-01-01 00:08:21+00",
        })
      );
      yield* apply([reply("502", "U0MAYA"), reply("503", "U0DAN")]);
      expect(yield* root).toEqual(
        expect.objectContaining({
          reply_count: 3,
          reply_member_ids: ["U0DAN", "U0MAYA"],
          latest_reply_at: "1970-01-01 00:08:23+00",
        })
      );
    })
  );

  it.effect("a fetched thread page does not count its replies twice", () =>
    Effect.gen(function* () {
      const { workspaceId, apply } = yield* setUp("reply-page");
      const inThread = (id: string, replyCount: number) =>
        upsert(
          message(id, `message ${id}`, {
            thread: {
              rootId: x("600"),
              replyCount,
              replyMemberIds: replyCount > 0 ? [x("U0MAYA")] : [],
              latestReplyAt: replyCount > 0 ? new Date(602_000) : null,
              broadcast: false,
              locked: false,
            },
          })
        );
      yield* apply([upsert(message("600", "root"))]);
      yield* apply([
        inThread("600", 2),
        inThread("601", 0),
        inThread("602", 0),
      ]);
      const rows = yield* snapshot(workspaceId);
      expect(rows.messages.find((row) => row.external_id === "600")).toEqual(
        expect.objectContaining({ reply_count: 2 })
      );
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

  it.effect(
    "SR-02: a reaction follows Slack's event order in either delivery order, and can be added again after a removal",
    () =>
      Effect.gen(function* () {
        const { workspaceId, apply } = yield* setUp("reaction-order");
        const reaction = (
          tag: "ReactionAdded" | "ReactionRemoved",
          at: number
        ): ChatChange => ({
          _tag: tag,
          conversationId: CHANNEL,
          messageId: x("410"),
          emoji: "eyes",
          memberId: ME,
          at: new Date(at),
        });
        const stored = () =>
          Effect.map(
            snapshot(workspaceId),
            ({ reactions }) => reactions.length
          );
        yield* apply([upsert(message("410", "hello"))]);
        yield* apply([
          reaction("ReactionAdded", 1000),
          reaction("ReactionRemoved", 2000),
        ]);
        const inOrder = yield* stored();
        yield* apply([
          reaction("ReactionRemoved", 4000),
          reaction("ReactionAdded", 3000),
        ]);
        const swapped = yield* stored();
        yield* apply([reaction("ReactionAdded", 5000)]);
        const addedAgain = yield* stored();
        yield* apply([reaction("ReactionRemoved", 6000)]);
        yield* apply([reaction("ReactionAdded", 7000)]);
        const readded = yield* stored();
        yield* apply([reaction("ReactionAdded", 9000)]);
        yield* apply([reaction("ReactionRemoved", 8000)]);
        expect([
          inOrder,
          swapped,
          addedAgain,
          readded,
          yield* stored(),
        ]).toEqual([0, 0, 1, 1, 1]);
      })
  );

  it.effect("a Slack Connect reaction keeps its image as others join it", () =>
    Effect.gen(function* () {
      const { workspaceId, apply } = yield* setUp("partner-emoji");
      const url = "https://emoji.slack-edge.com/T0PARTNER/autumn/b75a8fb6.png";
      yield* apply([
        upsert(message("450", "hello")),
        {
          _tag: "ReactionsReplaced",
          conversationId: CHANNEL,
          messageId: x("450"),
          reactions: [{ emoji: "autumn", memberIds: [x("U0MAYA")], url }],
        },
        {
          _tag: "ReactionAdded",
          conversationId: CHANNEL,
          messageId: x("450"),
          emoji: "autumn",
          memberId: ME,
          at: new Date(0),
        },
      ]);
      const db = yield* Database;
      const reactions = yield* Effect.promise(async () =>
        loadReactions(
          db,
          await db
            .select()
            .from(chatMessage)
            .where(eq(chatMessage.workspaceId, workspaceId))
        )
      );
      expect([...reactions.values()]).toEqual([
        [
          {
            emoji: "autumn",
            count: 2,
            memberIds: [x("U0MAYA"), ME],
            url,
          },
        ],
      ]);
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
            sql`SELECT m.last_read_message_id FROM chat_memberships m JOIN chat_conversations c ON c.id = m.conversation_id WHERE c.workspace_id = ${workspaceId}`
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
      const feed = yield* ChatEvents;
      const batch = Option.getOrThrow(yield* feed.list(owner, workspaceId, 0));
      const tags = batch.events.map((stored) => ({
        seq: stored.seq,
        tag: stored.event._tag,
      }));
      expect(tags).toEqual([
        { seq: 1, tag: "conversation.changed" },
        { seq: 2, tag: "membership.changed" },
        { seq: 4, tag: "message.upserted" },
      ]);
      expect(batch.through).toBe(5);
      expect(
        Option.getOrThrow(yield* feed.list(owner, workspaceId, 4))
      ).toEqual({ events: [], through: 5 });
    })
  );

  it.effect("re-applying an unchanged page writes no events", () =>
    Effect.gen(function* () {
      const { owner, workspaceId, apply } = yield* setUp("steady");
      const page: readonly ChatChange[] = [
        upsert(message("650", "same")),
        {
          _tag: "ReactionsReplaced",
          conversationId: CHANNEL,
          messageId: x("650"),
          reactions: [{ emoji: "tada", memberIds: [ME, x("U0MAYA")] }],
        },
      ];
      yield* apply(page);
      const feed = yield* ChatEvents;
      const before = Option.getOrThrow(yield* feed.list(owner, workspaceId, 0));
      yield* apply(page);
      const after = Option.getOrThrow(
        yield* feed.list(owner, workspaceId, before.through)
      );
      expect(after).toEqual({ events: [], through: before.through });
      yield* apply([upsert(message("650", "same", { editedAt: new Date() }))]);
      const edited = Option.getOrThrow(
        yield* feed.list(owner, workspaceId, before.through)
      );
      expect(edited.events.map((stored) => stored.event._tag)).toEqual([
        "message.upserted",
      ]);
    })
  );

  it.effect("a resynced membership page writes only what changed", () =>
    Effect.gen(function* () {
      const { owner, workspaceId, apply } = yield* setUp("rejoin");
      const feed = yield* ChatEvents;
      const page: readonly ChatChange[] = [
        channel(CHANNEL, "eng"),
        {
          _tag: "MembershipSet",
          conversationId: CHANNEL,
          memberId: ME,
          state: "joined",
          at: new Date(0),
          muted: true,
        },
        channel(SECRET, "secret"),
        joined(SECRET),
      ];
      const start = Option.getOrThrow(yield* feed.list(owner, workspaceId, 0));
      yield* apply(page);
      const first = Option.getOrThrow(
        yield* feed.list(owner, workspaceId, start.through)
      );
      expect(
        first.events.map((stored) => stored.event._tag).toSorted()
      ).toEqual([
        "conversation.changed",
        "membership.changed",
        "membership.changed",
      ]);
      yield* apply(page);
      const again = Option.getOrThrow(
        yield* feed.list(owner, workspaceId, first.through)
      );
      expect(again).toEqual({ events: [], through: first.through });
      const db = yield* Database;
      const muted = yield* Effect.promise(() =>
        db.execute<{ external_id: string; muted: boolean }>(
          sql`SELECT c.external_id, m.muted FROM chat_memberships m JOIN chat_conversations c ON c.id = m.conversation_id WHERE c.workspace_id = ${workspaceId} ORDER BY c.external_id`
        )
      );
      expect(muted.rows).toEqual([
        { external_id: CHANNEL, muted: true },
        { external_id: SECRET, muted: false },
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

  it.effect(
    "a search glimpse never overwrites an edit or a delete, in any order",
    () =>
      Effect.gen(function* () {
        const results = yield* Effect.forEach(
          permutations([searched, v2, removed]),
          (order, index) =>
            Effect.gen(function* () {
              const { workspaceId, apply } = yield* setUp(`glimpse${index}`);
              for (const change of order) {
                yield* apply([change]);
              }
              return (yield* snapshot(workspaceId)).messages;
            })
        );
        expect(results).toHaveLength(6);
        for (const rows of results) {
          expect(rows).toEqual([
            expect.objectContaining({
              external_id: "100",
              plain_text: "",
              deleted_at: "1970-01-01 00:03:20+00",
            }),
          ]);
        }
      })
  );

  it.effect(
    "a glimpse fills a gap, then history overwrites it with the exact message",
    () =>
      Effect.gen(function* () {
        const { workspaceId, apply } = yield* setUp("glimpse-fill");
        const rows = () =>
          Effect.map(snapshot(workspaceId), (stored) => stored.messages);
        yield* apply([glimpse(message("100", "edited"))]);
        const glimpsed = yield* rows();
        yield* apply([v2]);
        yield* apply([glimpse(message("100", "stale text from search"))]);
        expect([glimpsed, yield* rows()]).toEqual([
          [
            expect.objectContaining({
              external_id: "100",
              plain_text: "edited",
              edited_at: null,
            }),
          ],
          [
            expect.objectContaining({
              external_id: "100",
              plain_text: "edited",
              edited_at: "1970-01-01 00:02:30+00",
            }),
          ],
        ]);
      })
  );

  it.effect("glimpsed replies count toward their root once", () =>
    Effect.gen(function* () {
      const { workspaceId, apply } = yield* setUp("glimpse-replies");
      const reply = (id: string) =>
        glimpse(
          message(id, `reply ${id}`, {
            thread: {
              rootId: x("900"),
              replyCount: 0,
              replyMemberIds: [],
              latestReplyAt: null,
              broadcast: false,
              locked: false,
            },
          })
        );
      yield* apply([
        glimpse(message("900", "root")),
        reply("901"),
        reply("902"),
      ]);
      yield* apply([reply("901"), reply("902")]);
      const root = (yield* snapshot(workspaceId)).messages.find(
        (row) => row.external_id === "900"
      );
      expect(root).toEqual(
        expect.objectContaining({
          thread_root_id: "900",
          reply_count: 2,
          latest_reply_at: "1970-01-01 00:15:02+00",
        })
      );
    })
  );

  it.effect("joins and leaves keep the conversation roster live", () =>
    Effect.gen(function* () {
      const { workspaceId, apply } = yield* setUp("roster");
      const roster = () =>
        Effect.flatMap(Database, (db) =>
          Effect.promise(async () => {
            const result = await db.execute<{ member: string }>(
              sql`SELECT member_external_id AS member FROM chat_conversation_members WHERE workspace_id = ${workspaceId} ORDER BY member_external_id`
            );
            return result.rows.map((row) => row.member);
          })
        );
      const member = (memberId: string, present: boolean): ChatChange => ({
        _tag: "ConversationMemberSet",
        conversationId: CHANNEL,
        memberId: x(memberId),
        present,
      });
      yield* apply([
        {
          _tag: "ConversationMembersSet",
          conversationId: CHANNEL,
          memberIds: [ME, x("U0MAYA")],
        },
      ]);
      yield* apply([member("U0DAN", true), member("U0DAN", true)]);
      const joined = yield* roster();
      yield* apply([member("U0MAYA", false), member("U0NOBODY", false)]);
      expect([joined, yield* roster()]).toEqual([
        ["U0DAN", "U0MAYA", "U0ME"],
        ["U0DAN", "U0ME"],
      ]);
    })
  );
});
