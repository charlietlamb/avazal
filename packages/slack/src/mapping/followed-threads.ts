import type { FollowedThreadRef } from "@avazal/schema/chat-followed-threads";
import type { ThreadSubscription } from "../schemas/thread-subscriptions";
import { isUnreadTs } from "./ts";

const toFollowedThread = (
  subscription: ThreadSubscription
): typeof FollowedThreadRef.Encoded => ({
  conversationId: subscription.channel_id,
  rootId: subscription.timestamp,
  lastReadId:
    subscription.last_read === undefined ||
    subscription.last_read === "" ||
    isUnreadTs(subscription.last_read)
      ? null
      : subscription.last_read,
});

export const followedThreadRefs = (
  subscriptions: readonly ThreadSubscription[]
): readonly (typeof FollowedThreadRef.Encoded)[] => [
  ...new Map(
    subscriptions.map((subscription) => [
      `${subscription.channel_id}:${subscription.timestamp}`,
      toFollowedThread(subscription),
    ])
  ).values(),
];
