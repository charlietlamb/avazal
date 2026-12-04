import { expect } from "bun:test";
import type { ChatChange } from "@avazal/chat/domain/changes";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { Database } from "@avazal/db/client";
import { chatThreadState } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { by, id, plain, say } from "@avazal/fixtures/chat-board-builders";
import type { SidebarPage } from "@avazal/schema/chat/api/read";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { ChatApiHarness, signedIn } from "../chat-read-harness";
import { connectSlack, json, SLACK } from "../chat-write-harness";

const general = id(SLACK.general);
const fromBob = by(SLACK.bob);

const unreadOf = (body: SidebarPage, channel: string) =>
  body.rows.find((row) => row.conversation.externalId === channel)?.unread;

const readSlackCursor = (fake: typeof SlackFake.Service, memberId: string) =>
  Effect.map(
    fake.grantToken(memberId),
    (token) => (channel: string) =>
      Effect.promise(async () => {
        const response = await fetch(
          `${fake.apiUrl}/conversations.info?channel=${channel}`,
          { headers: { authorization: `Bearer ${token}` } }
        );
        const body: { channel: { last_read?: string } } = await response.json();
        return body.channel.last_read;
      })
  );

const thread = (now: number, memberId: string, index: number) => {
  const rootAt = new Date(now - 120_000 + index * 1000);
  const replyAt = new Date(rootAt.getTime() + 1);
  const root = say(rootAt, fromBob, plain(`Root ${index}`));
  const reply = say(replyAt, fromBob, plain(`Reply ${index}`), { rootAt });
  const following = index < 35;
  return {
    root,
    reply,
    following,
    changes: [
      {
        _tag: "MessageUpserted",
        conversationId: general,
        message: { ...root, fileIds: [] },
      },
      {
        _tag: "MessageUpserted",
        conversationId: general,
        message: { ...reply, fileIds: [] },
      },
      {
        _tag: "ThreadStateSet",
        conversationId: general,
        rootId: root.id,
        memberId: id(memberId),
        following,
        lastRead: null,
        rewind: false,
        source: "provider",
      },
    ] satisfies readonly ChatChange[],
  };
};

it.live(ChatApiHarness, 180_000)("mark workspace read", (it) => {
  it.effect(
    "marks fresh conversation cursors in Slack and all unread followed threads locally",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const db = yield* Database;
        const store = yield* ChatStore;
        const { call, conversationOf, dm, memberId, refresh, workspaceId } =
          yield* connectSlack("chat-read-all");
        const seeds = Array.from({ length: 36 }, (_, index) => index);
        const now = yield* Clock.currentTimeMillis;
        const threads = seeds.map((index) => thread(now, memberId, index));
        yield* store.apply(
          workspaceId,
          threads.flatMap(({ changes }) => changes)
        );

        const list = () =>
          call(`/v1/chat/threads?workspaceId=${workspaceId}&limit=30`);
        const firstPage = yield* list();
        expect(firstPage.status).toBe(200);
        expect(firstPage.body.threads).toHaveLength(30);
        expect(firstPage.body.hasMore).toBe(true);

        const newcomer = yield* fake.post({
          channel: SLACK.general,
          user: SLACK.bob,
          text: "Never loaded by the client",
        });
        const direct = yield* fake.post({
          channel: dm,
          user: SLACK.bob,
          text: "Another conversation",
        });
        yield* refresh(SLACK.general);
        yield* refresh(dm);
        const sidebar = () =>
          call(`/v1/chat/sidebar?workspaceId=${workspaceId}`);
        const before = yield* sidebar();
        expect(before.status).toBe(200);
        expect(before.body.threads.withReplies).toBe(35);
        for (const channel of [SLACK.general, dm]) {
          expect(unreadOf(before.body, channel)).toBeGreaterThan(0);
        }
        const oldRead = json("POST", { workspaceId });
        const stranger = yield* signedIn("chat-read-all-stranger");
        expect(yield* stranger.call("/v1/realtime/read-all", oldRead)).toEqual({
          status: 404,
          body: { _tag: "ReadAllWorkspaceNotFound" },
        });

        const result = yield* call("/v1/realtime/read-all", oldRead);
        expect(result.status).toBe(200);
        expect(new Set(result.body.threads)).toEqual(
          new Set(
            threads
              .filter(({ following }) => following)
              .map(({ root, reply }) => ({
                conversationId: SLACK.general,
                rootId: root.id,
                messageId: reply.id,
              }))
          )
        );
        expect((yield* list()).body).toMatchObject({
          threads: [],
          hasMore: false,
        });
        const after = yield* sidebar();
        expect(after.status).toBe(200);
        expect(after.body.threads).toMatchObject({
          mentions: 0,
          unread: 0,
          withReplies: 0,
        });
        expect(unreadOf(after.body, SLACK.general)).toBe(0);
        expect(unreadOf(after.body, dm)).toBe(0);

        const slackCursor = yield* readSlackCursor(fake, memberId);
        expect(yield* slackCursor(SLACK.general)).toBe(newcomer.ts);
        expect(yield* slackCursor(dm)).toBe(direct.ts);
        const stored = yield* Effect.promise(() =>
          db
            .select({
              rootId: chatThreadState.rootMessageId,
              following: chatThreadState.following,
              lastRead: chatThreadState.lastReadMessageId,
              source: chatThreadState.source,
            })
            .from(chatThreadState)
            .where(
              eq(chatThreadState.conversationId, conversationOf(SLACK.general))
            )
        );
        expect(stored).toHaveLength(threads.length);
        expect(new Set(stored)).toEqual(
          new Set(
            threads.map(({ root, reply, following }) => ({
              rootId: root.id,
              following,
              lastRead: following ? reply.id : null,
              source: "provider",
            }))
          )
        );
        expect((yield* call("/v1/realtime/read-all", oldRead)).body).toEqual({
          threads: [],
        });
      }).pipe(Effect.scoped)
  );

  it.effect("keeps a Slack-rejected conversation unread until retry", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const { call, dm, memberId, refresh, workspaceId } = yield* connectSlack(
        "chat-read-all-retry"
      );
      const slackCursor = yield* readSlackCursor(fake, memberId);
      const channels = [SLACK.general, dm];
      const targets = yield* Effect.forEach(channels, (channel) =>
        Effect.gen(function* () {
          const previous = yield* slackCursor(channel);
          const { ts } = yield* fake.post({
            channel,
            user: SLACK.bob,
            text: "Unread before bulk mark",
          });
          yield* refresh(channel);
          return { channel, previous, ts };
        })
      );
      const sidebar = () => call(`/v1/chat/sidebar?workspaceId=${workspaceId}`);
      const readAll = () =>
        call("/v1/realtime/read-all", json("POST", { workspaceId }));
      const marks = () =>
        Effect.map(fake.requests(), (requests) =>
          requests
            .filter(
              (request) =>
                request.tokenUserId === memberId &&
                request.method === "conversations.mark"
            )
            .map(({ params }) => ({ channel: params.channel, ts: params.ts }))
        );

      const before = yield* sidebar();
      expect(before.status).toBe(200);
      for (const channel of channels) {
        expect(unreadOf(before.body, channel)).toBeGreaterThan(0);
      }

      const markCount = (yield* marks()).length;
      yield* fake.refuseNext("conversations.mark", "channel_not_found");
      expect(yield* readAll()).toEqual({
        status: 200,
        body: { conversationsFailed: true, threads: [] },
      });
      const attempts = (yield* marks()).slice(markCount);
      expect(attempts).toHaveLength(targets.length);
      expect(new Set(attempts)).toEqual(
        new Set(targets.map(({ channel, ts }) => ({ channel, ts })))
      );

      const partial = yield* sidebar();
      expect(partial.status).toBe(200);
      for (const { channel, previous, ts } of targets) {
        const rejected = channel === attempts[0]?.channel;
        expect(unreadOf(partial.body, channel)).toBe(
          rejected ? unreadOf(before.body, channel) : 0
        );
        expect(yield* slackCursor(channel)).toBe(rejected ? previous : ts);
      }

      expect(yield* readAll()).toEqual({ status: 200, body: { threads: [] } });
      expect((yield* marks()).slice(markCount + attempts.length)).toEqual(
        attempts.slice(0, 1)
      );
      const after = yield* sidebar();
      expect(after.status).toBe(200);
      for (const { channel, ts } of targets) {
        expect(unreadOf(after.body, channel)).toBe(0);
        expect(yield* slackCursor(channel)).toBe(ts);
      }
    }).pipe(Effect.scoped)
  );
});
