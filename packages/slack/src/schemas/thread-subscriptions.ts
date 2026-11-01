import { FOLLOWED_THREADS_MAX } from "@avazal/schema/chat-followed-threads";
import { Schema } from "effect";

export const THREAD_SUBSCRIPTIONS_METHOD = "subscriptions.thread.getTimestamps";
export const THREAD_SUBSCRIPTIONS_PAGE_SIZE = 100;
export const THREAD_SUBSCRIPTIONS_MAX_PAGES = Math.ceil(
  FOLLOWED_THREADS_MAX / THREAD_SUBSCRIPTIONS_PAGE_SIZE
);

export const ThreadSubscription = Schema.Struct({
  channel_id: Schema.String,
  timestamp: Schema.String,
  last_read: Schema.optional(Schema.String),
});
export type ThreadSubscription = typeof ThreadSubscription.Type;

export const ThreadSubscriptionsPage = Schema.Struct({
  subscriptions: Schema.optionalWith(Schema.Array(ThreadSubscription), {
    default: () => [],
  }),
  response_metadata: Schema.optional(
    Schema.Struct({ next_cursor: Schema.optional(Schema.String) })
  ),
});
export type ThreadSubscriptionsPage = typeof ThreadSubscriptionsPage.Type;

export const threadSubscriptionsParams = (
  cursor: string
): Readonly<Record<string, string>> => ({
  mode: "all_subscriptions",
  limit: String(THREAD_SUBSCRIPTIONS_PAGE_SIZE),
  priority_mode: "all",
  fetch_threads_state: "false",
  ...(cursor === "" ? {} : { cursor }),
});

export const nextThreadSubscriptionsCursor = (
  page: ThreadSubscriptionsPage
): string => page.response_metadata?.next_cursor ?? "";
