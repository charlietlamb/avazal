import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatEvent, chatMessage, chatThreadState } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { and, eq, isNull, sql } from "drizzle-orm";
import { Effect } from "effect";
import { ChatApiHarness } from "../chat-read-harness";
import { connectSlack, SLACK } from "../chat-write-harness";

const READ_AT = "2026-01-01T00:00:00.000Z";
const LATER_READ_AT = "2026-01-02T00:00:00.000Z";
const OTHER_ROOT = "1.000200";

const threadRows = (conversationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    return yield* Effect.promise(() =>
      db
        .select({
          rootId: chatThreadState.rootMessageId,
          following: chatThreadState.following,
          lastRead: chatThreadState.lastReadMessageId,
          source: chatThreadState.source,
        })
        .from(chatThreadState)
        .where(eq(chatThreadState.conversationId, conversationId))
    );
  });

const rootIn = (conversationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({ id: chatMessage.externalId })
        .from(chatMessage)
        .where(
          and(
            eq(chatMessage.conversationId, conversationId),
            isNull(chatMessage.threadRootId)
          )
        )
        .limit(1)
    );
    return row?.id ?? (yield* Effect.dieMessage("no root message"));
  });

it.live(ChatApiHarness, 180_000)("followed threads import", (it) => {
  it.effect(
    "imports a Slack snapshot, skips unknown channels and unfollows removed threads",
    () =>
      Effect.gen(function* () {
        const { call, conversationOf, memberId, workspaceId } =
          yield* connectSlack("chat-follow");
        const general = conversationOf(SLACK.general);
        const rootId = yield* rootIn(general);
        const path = `/v1/chat/workspaces/${workspaceId}/followed-threads`;
        const put = (body: unknown) =>
          call(path, { method: "PUT", body: JSON.stringify(body) });
        const snapshot = {
          memberId,
          threads: [
            {
              conversationId: SLACK.general,
              rootId,
              lastRead: { messageId: rootId, at: READ_AT },
            },
            {
              conversationId: "C0UNKNOWN",
              rootId: "1.000100",
              lastRead: null,
            },
          ],
        };

        const wrongUser = yield* put({ ...snapshot, memberId: "U0SOMEONE" });
        const first = yield* put(snapshot);
        const repeat = yield* put(snapshot);
        const followed = yield* threadRows(general);
        const cleared = yield* put({ memberId, threads: [] });
        const after = yield* threadRows(general);

        expect({
          wrongUser: [wrongUser.status, wrongUser.body._tag],
          first: [first.status, first.body],
          repeat: repeat.body,
          followed,
          cleared: cleared.body,
          after,
        }).toEqual({
          wrongUser: [422, "ChatRejected"],
          first: [200, { following: 1, unfollowed: 0, behind: [], skipped: 1 }],
          repeat: { following: 1, unfollowed: 0, behind: [], skipped: 1 },
          followed: [
            { rootId, following: true, lastRead: rootId, source: "provider" },
          ],
          cleared: { following: 0, unfollowed: 1, behind: [], skipped: 0 },
          after: [
            { rootId, following: false, lastRead: rootId, source: "provider" },
          ],
        });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "Slack claims a thread Avazal followed for you, so unfollowing in Slack sticks",
    () =>
      Effect.gen(function* () {
        const { call, conversationOf, memberId, workspaceId } =
          yield* connectSlack("chat-follow-claim");
        const general = conversationOf(SLACK.general);
        const rootId = yield* rootIn(general);
        const db = yield* Database;
        const put = (threads: readonly unknown[]) =>
          call(`/v1/chat/workspaces/${workspaceId}/followed-threads`, {
            method: "PUT",
            body: JSON.stringify({ memberId, threads }),
          });
        const thread = {
          conversationId: SLACK.general,
          rootId,
          lastRead: null,
        };

        yield* put([thread]);
        yield* Effect.promise(() =>
          db
            .update(chatThreadState)
            .set({ source: "avazal" })
            .where(eq(chatThreadState.conversationId, general))
        );
        yield* put([thread]);
        const claimed = yield* threadRows(general);
        const cleared = yield* put([]);
        const after = yield* threadRows(general);

        expect({ claimed, cleared: cleared.body, after }).toEqual({
          claimed: [
            { rootId, following: true, lastRead: null, source: "provider" },
          ],
          cleared: { following: 0, unfollowed: 1, behind: [], skipped: 0 },
          after: [
            { rootId, following: false, lastRead: null, source: "provider" },
          ],
        });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "fetches replies again while a followed thread has fewer than Slack reports",
    () =>
      Effect.gen(function* () {
        const { call, conversationOf, memberId, workspaceId } =
          yield* connectSlack("chat-follow-behind");
        const general = conversationOf(SLACK.general);
        const rootId = yield* rootIn(general);
        const db = yield* Database;
        const put = () =>
          call(`/v1/chat/workspaces/${workspaceId}/followed-threads`, {
            method: "PUT",
            body: JSON.stringify({
              memberId,
              threads: [
                { conversationId: SLACK.general, rootId, lastRead: null },
              ],
            }),
          });
        const setReplies = (replyCount: number) =>
          Effect.promise(() =>
            db
              .update(chatMessage)
              .set({ replyCount })
              .where(
                and(
                  eq(chatMessage.conversationId, general),
                  eq(chatMessage.externalId, rootId)
                )
              )
          );

        yield* put();
        yield* setReplies(2);
        const behind = yield* put();
        yield* setReplies(0);
        const caughtUp = yield* put();

        expect({
          behind: behind.body.behind,
          caughtUp: caughtUp.body.behind,
        }).toEqual({
          behind: [{ conversationId: SLACK.general, rootId }],
          caughtUp: [],
        });
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a repeated snapshot rewrites and announces nothing, a moved read announces one thread",
    () =>
      Effect.gen(function* () {
        const { call, conversationOf, memberId, workspaceId } =
          yield* connectSlack("chat-follow-noop");
        const general = conversationOf(SLACK.general);
        const rootId = yield* rootIn(general);
        const db = yield* Database;
        const thread = (root: string, at: string) => ({
          conversationId: SLACK.general,
          rootId: root,
          lastRead: { messageId: root, at },
        });
        const put = (threads: readonly unknown[]) =>
          call(`/v1/chat/workspaces/${workspaceId}/followed-threads`, {
            method: "PUT",
            body: JSON.stringify({ memberId, threads }),
          });
        const state = Effect.promise(async () => ({
          versions: await db
            .select({
              rootId: chatThreadState.rootMessageId,
              version: sql<string>`${chatThreadState}.xmin::text`,
            })
            .from(chatThreadState)
            .where(eq(chatThreadState.conversationId, general))
            .orderBy(chatThreadState.rootMessageId),
          announced: await db.$count(
            chatEvent,
            and(
              eq(chatEvent.workspaceId, workspaceId),
              eq(chatEvent.type, "thread.changed")
            )
          ),
        }));
        const snapshot = [thread(rootId, READ_AT), thread(OTHER_ROOT, READ_AT)];

        yield* put(snapshot);
        const first = yield* state;
        yield* put(snapshot);
        const repeated = yield* state;
        yield* put([
          thread(rootId, READ_AT),
          thread(OTHER_ROOT, LATER_READ_AT),
        ]);
        const moved = yield* state;

        expect({
          repeated,
          moved: {
            announced: moved.announced - first.announced,
            rewritten: moved.versions
              .filter(
                (row) =>
                  !first.versions.some(
                    (before) => before.version === row.version
                  )
              )
              .map((row) => row.rootId),
          },
        }).toEqual({
          repeated: first,
          moved: { announced: 1, rewritten: [OTHER_ROOT] },
        });
      }).pipe(Effect.scoped)
  );

  it.effect("counts a thread listed twice in one snapshot once", () =>
    Effect.gen(function* () {
      const { call, conversationOf, memberId, workspaceId } =
        yield* connectSlack("chat-follow-dupes");
      const general = conversationOf(SLACK.general);
      const rootId = yield* rootIn(general);
      const thread = {
        conversationId: SLACK.general,
        rootId,
        lastRead: { messageId: rootId, at: READ_AT },
      };
      const imported = yield* call(
        `/v1/chat/workspaces/${workspaceId}/followed-threads`,
        {
          method: "PUT",
          body: JSON.stringify({ memberId, threads: [thread, thread] }),
        }
      );
      const followed = yield* threadRows(general);

      expect({ imported: [imported.status, imported.body], followed }).toEqual({
        imported: [
          200,
          { following: 1, unfollowed: 0, behind: [], skipped: 0 },
        ],
        followed: [
          { rootId, following: true, lastRead: rootId, source: "provider" },
        ],
      });
    }).pipe(Effect.scoped)
  );
});
