import { followedThreadRefs } from "@avazal/slack/mapping/history/followed-threads";
import {
  THREAD_SUBSCRIPTIONS_MAX_PAGES,
  THREAD_SUBSCRIPTIONS_METHOD,
  ThreadSubscriptionsPage,
  threadSubscriptionsParams,
} from "@avazal/slack/schemas/messages/thread-subscriptions";
import { nextCursor } from "@avazal/slack/transport/cursor-stream";
import { Duration, Effect, Option } from "effect";
import { SlackImport } from "../import/import";
import { ImportApi } from "../import/import-api";
import { snapshotTask } from "../import/sync/snapshot-sync";
import { SlackCallFailed } from "../transport/slack-errors";
import { collectPages } from "../transport/slack-pages";
import { SlackWeb } from "../transport/web-api";

export const followedThreads = (teamId: string) =>
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const { items, complete } = yield* collectPages(
      Option.none(),
      (cursor) =>
        Effect.map(
          web.call(
            teamId,
            THREAD_SUBSCRIPTIONS_METHOD,
            threadSubscriptionsParams(Option.getOrElse(cursor, () => "")),
            ThreadSubscriptionsPage
          ),
          (page) => ({
            items: page.subscriptions,
            next: nextCursor(page),
          })
        ),
      THREAD_SUBSCRIPTIONS_MAX_PAGES
    );
    if (!complete) {
      return yield* new SlackCallFailed({
        method: THREAD_SUBSCRIPTIONS_METHOD,
        error: "too_many_threads",
        transient: false,
      });
    }
    return followedThreadRefs(items);
  }).pipe(Effect.withSpan("SlackFollowedThreads.read"));

export const followedThreadsTask = snapshotTask({
  name: "followedThreads",
  every: Duration.minutes(15),
  read: followedThreads,
  push: (workspaceId, memberId, threads) =>
    Effect.gen(function* () {
      const { behind } = yield* (yield* ImportApi).importThreads(workspaceId, {
        memberId,
        threads,
      });
      yield* (yield* SlackImport).threads(workspaceId, behind);
    }),
});
