import { followedThreadRefs } from "@avazal/slack/followed-threads";
import {
  nextThreadSubscriptionsCursor,
  THREAD_SUBSCRIPTIONS_MAX_PAGES,
  THREAD_SUBSCRIPTIONS_METHOD,
  ThreadSubscriptionsPage,
  threadSubscriptionsParams,
} from "@avazal/slack/thread-subscriptions";
import { Duration, Effect, Option } from "effect";
import { ImportApi } from "./import-api";
import { SlackCallFailed } from "./slack-errors";
import { collectPages } from "./slack-pages";
import { snapshotTask } from "./snapshot-sync";
import { SlackWeb } from "./web-api";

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
            next: Option.liftPredicate(
              nextThreadSubscriptionsCursor(page),
              (next) => next !== ""
            ),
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
    Effect.flatMap(ImportApi, (api) =>
      api.importThreads(workspaceId, { memberId, threads })
    ),
});
