import { expect } from "bun:test";
import { ChatSync } from "@avazal/chat-sync/services/chat-sync";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { toExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { Clock, Effect } from "effect";
import { ChatApiHarness } from "../chat-read-harness";
import { connectSlack, json, SLACK } from "../chat-write-harness";

it.live(ChatApiHarness, 60_000)("Slack followed thread cursor", (it) => {
  it.effect(
    "preserves the order of replies sharing a millisecond in snapshots, read updates and both badges",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const slug = "threadcursor";
        const me = "U0THREADCURSOR";
        const channel = "C0THREADCURSOR";
        const second = Math.floor((yield* Clock.currentTimeMillis) / 1000) - 60;
        const rootId = `${second}.122999`;
        const earlier = `${second}.123000`;
        const first = `${second}.123001`;
        const middle = `${second}.123002`;
        const last = `${second}.123099`;
        yield* fake.addConversation({
          id: channel,
          kind: "public_channel",
          name: slug,
          members: [me, SLACK.alice],
        });
        yield* fake.post({
          channel,
          user: SLACK.alice,
          text: "Thread",
          ts: rootId,
        });
        for (const ts of [earlier, first, middle, last]) {
          yield* fake.reply({
            channel,
            user: ts === first ? me : SLACK.alice,
            text: ts === middle ? `<@${me}>` : ts,
            threadTs: rootId,
            ts,
            ...(ts === middle
              ? {
                  blocks: [
                    {
                      type: "rich_text",
                      elements: [
                        {
                          type: "rich_text_section",
                          elements: [{ type: "user", user_id: me }],
                        },
                      ],
                    },
                  ],
                }
              : {}),
          });
        }
        const { call, conversationOf, memberId, workspaceId } =
          yield* connectSlack(slug);
        yield* (yield* ChatSync).handle({
          _tag: "ChatFetchReplies",
          workspaceId,
          conversationId: toExternalId(channel),
          rootId: toExternalId(rootId),
        });

        const snapshot = (messageId: string | null) =>
          call(
            `/v1/chat/workspaces/${workspaceId}/followed-threads`,
            json("PUT", {
              memberId,
              threads: [
                {
                  conversationId: channel,
                  rootId,
                  lastRead:
                    messageId === null
                      ? null
                      : {
                          messageId,
                          at: new Date(second * 1000 + 123).toISOString(),
                        },
                },
              ],
            })
          );
        const read = (messageId: string, unread = false) =>
          call(
            "/v1/realtime/read",
            json("POST", {
              conversationId: conversationOf(channel),
              threadRootId: rootId,
              messageId,
              unread,
            })
          );
        const badges = () =>
          Effect.gen(function* () {
            const sidebar = yield* call(
              `/v1/chat/sidebar?workspaceId=${workspaceId}`
            );
            const threads = yield* call(
              `/v1/chat/threads?workspaceId=${workspaceId}`
            );
            expect([sidebar.status, threads.status]).toEqual([200, 200]);
            return {
              sidebar: sidebar.body.threads,
              shelf: threads.body.threads.map(
                (thread: {
                  readonly root: { readonly id: string };
                  readonly newReplies: number;
                }) => [thread.root.id, thread.newReplies]
              ),
            };
          });
        const expected = (
          unread: number,
          mentions: number,
          replies: number
        ) => ({
          sidebar: {
            unread,
            mentions,
            withReplies: replies === 0 ? 0 : 1,
            conversations: replies === 0 ? [] : [conversationOf(channel)],
          },
          shelf: replies === 0 ? [] : [[rootId, replies]],
        });

        expect((yield* snapshot(null)).status).toBe(200);
        expect(yield* badges()).toEqual(expected(0, 1, 2));
        expect((yield* snapshot(first)).status).toBe(200);
        expect(yield* badges()).toEqual(expected(0, 1, 2));
        expect((yield* snapshot(middle)).status).toBe(200);
        expect(yield* badges()).toEqual(expected(1, 0, 1));
        expect((yield* snapshot(first)).status).toBe(200);
        expect(yield* badges()).toEqual(expected(1, 0, 1));
        expect((yield* read(last)).status).toBe(204);
        expect((yield* read(middle)).status).toBe(204);
        expect(yield* badges()).toEqual(expected(0, 0, 0));
        expect((yield* read(first, true)).status).toBe(204);
        expect(yield* badges()).toEqual(expected(0, 1, 2));
      }).pipe(Effect.scoped)
  );
});
