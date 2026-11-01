import type { FollowedThreadRef } from "@avazal/schema/chat-followed-threads";
import { Duration, Effect, Schema } from "effect";
import { ImportApi } from "./import-api";
import { collectPages } from "./slack-pages";
import { snapshotTask } from "./snapshot-sync";
import { NextCursor, SlackCallFailed, SlackWeb } from "./web-api";

const METHOD = "subscriptions.thread.getTimestamps";
const PAGE_SIZE = 100;
const MAX_PAGES = 50;
const UNREAD = /^0+\.0+$/;

const ThreadsPage = Schema.Struct({
  subscriptions: Schema.optionalWith(
    Schema.Array(
      Schema.Struct({
        channel_id: Schema.String,
        timestamp: Schema.String,
        last_read: Schema.optional(Schema.String),
      })
    ),
    { default: () => [] }
  ),
  response_metadata: NextCursor,
});

const toThread = (
  sub: (typeof ThreadsPage.Type)["subscriptions"][number]
): typeof FollowedThreadRef.Encoded => ({
  conversationId: sub.channel_id,
  rootId: sub.timestamp,
  lastReadId:
    sub.last_read && !UNREAD.test(sub.last_read) ? sub.last_read : null,
});

export const followedThreads = (teamId: string) =>
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const { items, complete } = yield* collectPages(
      "",
      (cursor) =>
        Effect.map(
          web.call(
            teamId,
            METHOD,
            {
              mode: "all_subscriptions",
              limit: String(PAGE_SIZE),
              priority_mode: "all",
              fetch_threads_state: "false",
              ...(cursor ? { cursor } : {}),
            },
            ThreadsPage
          ),
          (result) => ({
            items: result.subscriptions.map(toThread),
            next: result.response_metadata?.next_cursor ?? "",
          })
        ),
      MAX_PAGES
    );
    if (!complete) {
      return yield* new SlackCallFailed({
        method: METHOD,
        error: "too_many_threads",
        transient: false,
      });
    }
    return items;
  }).pipe(Effect.withSpan("SlackFollowedThreads.read"));

export const followedThreadsTask = snapshotTask({
  name: "followedThreads",
  every: Duration.minutes(15),
  read: followedThreads,
  push: (workspaceId, memberId, threads) =>
    Effect.flatMap(ImportApi, (api) =>
      api.importThreads(workspaceId, { memberId, threads })
    ),
});
