import { expect } from "bun:test";
import type { ChatChange } from "@avazal/chat/domain/changes";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { by, id, plain, say } from "@avazal/fixtures/chat-board-builders";
import { it } from "@avazal/testing/effect-test";
import { Clock, Effect } from "effect";
import { ChatApiHarness } from "../chat-read-harness";
import { connectSlack, json, SLACK } from "../chat-write-harness";

it.live(ChatApiHarness, 60_000)("Slack thread opt-outs", (it) => {
  it.effect(
    "keeps an opt-out in a follow-all channel and DM through reads, provider refreshes and new replies",
    () =>
      Effect.gen(function* () {
        const store = yield* ChatStore;
        const { call, conversationOf, dm, memberId, workspaceId } =
          yield* connectSlack("thread-opt-outs");
        const now = yield* Clock.currentTimeMillis;
        const rootAt = new Date(now + 1000);
        const root = say(rootAt, by(SLACK.bob), plain("Thread root"));
        const replyAt = new Date(now + 2000);
        const initial = say(replyAt, by(SLACK.bob), plain("First reply"), {
          rootAt,
        });
        const snapshot = () =>
          call(
            `/v1/chat/workspaces/${workspaceId}/followed-threads`,
            json("PUT", { memberId, threads: [] })
          );
        const followAll = () =>
          call(
            `/v1/chat/workspaces/${workspaceId}/sidebar-import`,
            json("PUT", {
              memberId,
              lastUpdated: 1,
              sections: [],
              notifications: {
                channels: [
                  { conversationId: SLACK.general, followAllThreads: true },
                ],
              },
            })
          );

        expect((yield* followAll()).status).toBe(200);
        for (const channel of [SLACK.general, dm]) {
          const conversationId = conversationOf(channel);
          const upsert = (message: typeof root): ChatChange => ({
            _tag: "MessageUpserted",
            conversationId: id(channel),
            message: { ...message, fileIds: [] },
          });
          const assertThread = (following: boolean) =>
            Effect.gen(function* () {
              const response = yield* call(
                `/v1/chat/conversations/${conversationId}/messages/${root.id}/replies`
              );
              expect(response.status).toBe(200);
              expect(response.body.root.thread.following).toBe(following);
              expect(response.body.replies).not.toHaveLength(0);
              expect(response.body.replies).toEqual(
                expect.arrayContaining([
                  expect.objectContaining({
                    id: initial.id,
                    thread: expect.objectContaining({ following }),
                  }),
                ])
              );
            });
          const assertThreadsBadge = (unread: number) =>
            Effect.gen(function* () {
              const sidebar = yield* call(
                `/v1/chat/sidebar?workspaceId=${workspaceId}`
              );
              expect(sidebar.status).toBe(200);
              expect(sidebar.body.threads.withReplies).toBe(unread);
            });
          let relayId = 0;
          const relay = (
            type: "thread_subscribed" | "thread_unsubscribed" | "thread_marked",
            read?: { last_read: string; active: boolean }
          ) =>
            call(
              "/v1/realtime/slack-read-marked",
              json("POST", {
                workspaceId,
                event: {
                  type,
                  relay_id: `${channel}:${++relayId}`,
                  subscription: { channel, thread_ts: root.id, ...read },
                },
              })
            );
          const mark = (messageId: string, unread: boolean) =>
            call(
              "/v1/realtime/read",
              json("POST", {
                conversationId,
                threadRootId: root.id,
                messageId,
                unread,
              })
            );

          yield* store.apply(workspaceId, [upsert(root), upsert(initial)]);
          yield* assertThread(true);
          yield* assertThreadsBadge(1);

          expect((yield* relay("thread_unsubscribed")).status).toBe(204);
          expect((yield* snapshot()).status).toBe(200);
          expect((yield* followAll()).status).toBe(200);
          expect((yield* mark(initial.id, false)).status).toBe(204);
          expect((yield* mark(root.id, true)).status).toBe(204);
          expect(
            (yield* relay("thread_marked", {
              last_read: initial.id,
              active: true,
            })).status
          ).toBe(204);

          const newcomer = say(
            new Date(now + 3000),
            by(SLACK.bob),
            plain("Later reply"),
            {
              rootAt,
            }
          );
          const mine = say(
            new Date(now + 4000),
            by(memberId),
            plain("My later reply"),
            { rootAt }
          );
          yield* store.apply(workspaceId, [upsert(newcomer), upsert(mine)]);
          yield* assertThread(false);
          yield* assertThreadsBadge(0);

          expect((yield* relay("thread_subscribed")).status).toBe(204);
          yield* assertThread(true);
          yield* assertThreadsBadge(1);
          expect(
            (yield* relay("thread_marked", {
              last_read: newcomer.id,
              active: true,
            })).status
          ).toBe(204);
          yield* assertThreadsBadge(0);
          expect(
            (yield* relay("thread_marked", {
              last_read: initial.id,
              active: true,
            })).status
          ).toBe(204);
          yield* assertThreadsBadge(0);

          expect((yield* relay("thread_unsubscribed")).status).toBe(204);
          yield* assertThread(false);
          expect((yield* relay("thread_subscribed")).status).toBe(204);
          yield* assertThread(true);
          yield* assertThreadsBadge(0);
        }
      }).pipe(Effect.scoped)
  );
});
