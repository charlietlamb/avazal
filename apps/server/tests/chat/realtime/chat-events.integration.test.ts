import { expect } from "bun:test";
import type { ChatChange } from "@avazal/chat/domain/changes";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { Database } from "@avazal/db/client";
import { chatAccount, chatMembership, member } from "@avazal/db/schema";
import {
  type BoardMessage,
  by,
  id,
  plain,
  say,
  withReplies,
} from "@avazal/fixtures/chat-board-builders";
import { BOARD_ME } from "@avazal/fixtures/chat-boards";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import {
  ChatApiHarness,
  conversationNamed,
  signedIn,
  signedInWithBoard,
} from "../chat-read-harness";
import { openStream } from "./chat-stream";

interface StoredEvent {
  readonly event: { readonly _tag: string };
  readonly seq: number;
}

const react = (workspaceId: ChatWorkspaceId, emoji: string) =>
  Effect.flatMap(ChatStore, (store) =>
    store.apply(workspaceId, [
      {
        _tag: "ReactionAdded",
        conversationId: id("C0GENERAL"),
        messageId: id("1.000000"),
        emoji,
        memberId: id("U0MAYA"),
        at: new Date(0),
      },
    ])
  );

const LEADERSHIP = id("C0LEADERSHIP");

const upsert = (message: BoardMessage): ChatChange => ({
  _tag: "MessageUpserted",
  conversationId: LEADERSHIP,
  message: {
    id: message.id,
    sentAt: message.sentAt,
    author: message.author,
    kind: message.kind,
    system: message.system,
    content: message.content,
    attachments: message.attachments,
    thread: message.thread,
    editedAt: message.editedAt,
    restricted: message.restricted,
    fileIds: [],
    pinned: message.pinned,
  },
});

const leave = (workspaceId: ChatWorkspaceId, conversationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [account] = yield* Effect.promise(() =>
      db
        .select({ id: chatAccount.id })
        .from(chatAccount)
        .where(eq(chatAccount.workspaceId, workspaceId))
    );
    yield* Effect.promise(() =>
      db
        .update(chatMembership)
        .set({ leftAt: new Date() })
        .where(
          and(
            eq(chatMembership.accountId, account?.id ?? ""),
            eq(chatMembership.conversationId, conversationId)
          )
        )
    );
  });

interface ThreadEntry {
  readonly root: { readonly content: RichText };
}

it.live(ChatApiHarness, 60_000)("chat events", (it) => {
  it.effect("the feed pages after a seq and picks up a new apply", () =>
    Effect.gen(function* () {
      const { call, workspaceId } = yield* signedInWithBoard("chat-feed");
      const path = (after: number) =>
        `/v1/chat/events/list?workspaceId=${workspaceId}&after=${after}`;
      const all = yield* call(path(0));
      expect(all.status).toBe(200);
      const seqs = all.body.events.map((event: StoredEvent) => event.seq);
      expect(seqs).toEqual(
        Array.from({ length: seqs.length }, (_, index) => index + 1)
      );
      const last = seqs.at(-1) ?? 0;
      const general = yield* conversationNamed(call, workspaceId, "general");
      expect((yield* call(path(last))).body).toEqual({
        events: [],
        through: last,
      });
      yield* react(workspaceId, "tada");
      const fresh = yield* call(path(last));
      expect(
        fresh.body.events.map(
          (event: StoredEvent & { conversationId: string | null }) => [
            event.seq,
            event.event,
          ]
        )
      ).toEqual([
        [
          last + 1,
          {
            _tag: "reactions.changed",
            conversationId: general,
            messageId: "1.000000",
          },
        ],
      ]);
    }).pipe(Effect.scoped)
  );

  it.effect("the stream connects, then sends a hint after a store apply", () =>
    Effect.gen(function* () {
      const { call, session, workspaceId } =
        yield* signedInWithBoard("chat-sse");
      const stranger = yield* signedIn("chat-sse-stranger");
      const feed = yield* call(
        `/v1/chat/events/list?workspaceId=${workspaceId}&after=0`
      );
      const events: readonly StoredEvent[] = feed.body.events;
      const last = events.at(-1)?.seq ?? 0;
      const stream = yield* openStream("/v1/chat/events", session.jar.header());
      expect(stream.status).toBe(200);
      expect(yield* stream.next).toBe(": connected\nretry: 3000");
      const other = yield* openStream(
        "/v1/chat/events",
        stranger.session.jar.header()
      );
      expect(yield* other.next).toBe(": connected\nretry: 3000");
      yield* react(workspaceId, "rocket");
      const hint = JSON.parse((yield* stream.next).replace("data: ", ""));
      expect(hint).toMatchObject({ workspaceId, seq: last + 1 });
      expect(hint.events.at(-1)).toMatchObject({
        seq: last + 1,
        event: { _tag: "reactions.changed", messageId: "1.000000" },
      });
      const silent = yield* other.next.pipe(
        Effect.timeout("1 second"),
        Effect.option
      );
      expect(silent._tag).toBe("None");
    }).pipe(Effect.scoped)
  );

  it.effect(
    "a member removed from the org mid-stream gets no frame for the next change",
    () =>
      Effect.gen(function* () {
        const { session, owner, workspaceId } =
          yield* signedInWithBoard("chat-sse-removed");
        const stream = yield* openStream(
          "/v1/chat/events",
          session.jar.header()
        );
        expect(yield* stream.next).toBe(": connected\nretry: 3000");
        yield* react(workspaceId, "eyes");
        expect(yield* stream.next).toContain("reactions.changed");
        const db = yield* Database;
        yield* Effect.promise(() =>
          db
            .delete(member)
            .where(
              and(
                eq(member.userId, owner.userId),
                eq(member.organizationId, owner.organizationId)
              )
            )
        );
        yield* react(workspaceId, "wave");
        const silent = yield* stream.next.pipe(
          Effect.timeout("1 second"),
          Effect.option
        );
        expect(silent._tag).toBe("None");
      }).pipe(Effect.scoped)
  );

  it.effect(
    "an account revoked mid-stream gets no frame for the next change",
    () =>
      Effect.gen(function* () {
        const { session, workspaceId } =
          yield* signedInWithBoard("chat-sse-revoked");
        const stream = yield* openStream(
          "/v1/chat/events",
          session.jar.header()
        );
        expect(yield* stream.next).toBe(": connected\nretry: 3000");
        yield* react(workspaceId, "eyes");
        expect(yield* stream.next).toContain("reactions.changed");
        const db = yield* Database;
        yield* Effect.promise(() =>
          db
            .update(chatAccount)
            .set({ status: "revoked" })
            .where(eq(chatAccount.workspaceId, workspaceId))
        );
        yield* react(workspaceId, "wave");
        const silent = yield* stream.next.pipe(
          Effect.timeout("1 second"),
          Effect.option
        );
        expect(silent._tag).toBe("None");
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a member removed from a private channel stops seeing its threads and events",
    () =>
      Effect.gen(function* () {
        const { call, workspaceId } = yield* signedInWithBoard("chat-left");
        const store = yield* ChatStore;
        const now = Date.now();
        const rootAt = new Date(now - 60_000);
        const [root, ...replies] = withReplies(
          say(rootAt, by("U0TOM"), plain("Board deck review")),
          [
            say(new Date(now - 30_000), by("U0SARAH"), plain("On it"), {
              rootAt,
            }),
          ]
        );
        if (root === undefined) {
          return yield* Effect.dieMessage("no root");
        }
        yield* store.apply(workspaceId, [
          upsert(root),
          ...replies.map(upsert),
          {
            _tag: "ThreadStateSet",
            conversationId: LEADERSHIP,
            rootId: root.id,
            memberId: BOARD_ME,
            following: true,
            lastRead: null,
            rewind: false,
            source: "provider",
          },
        ]);
        const threadTitles = Effect.map(
          call(`/v1/chat/threads?workspaceId=${workspaceId}`),
          (response) =>
            response.body.threads.map((thread: ThreadEntry) =>
              plainText(thread.root.content)
            )
        );
        const before = yield* threadTitles;
        const leadership = yield* conversationNamed(
          call,
          workspaceId,
          "leadership"
        );
        const feed = yield* call(
          `/v1/chat/events/list?workspaceId=${workspaceId}&after=0`
        );
        const last = (feed.body.events as readonly StoredEvent[]).at(-1)?.seq;
        yield* leave(workspaceId, leadership);
        yield* store.apply(workspaceId, [
          upsert(
            say(
              new Date(now - 10_000),
              by("U0TOM"),
              plain("Numbers attached"),
              {
                rootAt,
              }
            )
          ),
        ]);
        const after = yield* threadTitles;
        const missed = yield* call(
          `/v1/chat/events/list?workspaceId=${workspaceId}&after=${last}`
        );

        expect({
          before: before.includes("Board deck review"),
          after: after.includes("Board deck review"),
          missed: missed.body.events,
        }).toEqual({ before: true, after: false, missed: [] });
      }).pipe(Effect.scoped)
  );
});
