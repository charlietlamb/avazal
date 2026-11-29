import type { FollowedThreadRef } from "@avazal/schema/chat/sidebar/followed-threads";
import type { ThreadSubscription } from "../../schemas/messages/thread-subscriptions";
import { isTs, isUnreadTs, tsToDate } from "../ts";

const toFollowedThread = (
  subscription: ThreadSubscription
): typeof FollowedThreadRef.Encoded => ({
  conversationId: subscription.channel_id,
  rootId: subscription.timestamp,
  lastRead:
    subscription.last_read === undefined ||
    !isTs(subscription.last_read) ||
    isUnreadTs(subscription.last_read)
      ? null
      : {
          messageId: subscription.last_read,
          at: tsToDate(subscription.last_read).toISOString(),
        },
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
