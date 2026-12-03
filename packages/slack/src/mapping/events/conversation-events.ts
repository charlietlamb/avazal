import type { ChatChangeOf } from "@avazal/chat/domain/changes";
import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  ChannelIdChangedEvent,
  ConversationLeftEvent,
  ConversationMarkedEvent,
  ConversationObjectEvent,
  ConversationRefEvent,
  HistoryChangedEvent,
  ImCreatedEvent,
  MemberConversationEvent,
  ThreadMarkedEvent,
  ThreadSubscriptionEvent,
} from "../../schemas/events/inner-events";
import {
  conversationChanges,
  conversationFields,
  membershipSet,
} from "../conversations/conversation";
import { toId } from "../ids";
import { isUnreadTs, tsToDate } from "../ts";
import {
  changesOnly,
  decoded,
  type EventHandler,
  followUpsOnly,
} from "./event-handler";

const membership = (
  conversationId: ExternalId,
  memberId: ExternalId,
  state: ChatChangeOf<"MembershipSet">["state"],
  eventTs: string,
  closed?: boolean
) => membershipSet(conversationId, memberId, state, tsToDate(eventTs), closed);

const created = decoded(ConversationObjectEvent, (event, context) => {
  const externalId = toId(event.channel.id);
  return changesOnly(
    externalId === null
      ? []
      : [
          {
            _tag: "ConversationUpserted",
            conversation: conversationFields(
              externalId,
              event.channel,
              context.authorizedMemberIds[0] ?? null
            ),
          },
        ]
  );
});

const refetch = decoded(ConversationRefEvent, (event) =>
  followUpsOnly([{ _tag: "FetchConversation", conversationId: event.channel }])
);

const removed = decoded(ConversationRefEvent, (event) =>
  changesOnly([{ _tag: "ConversationRemoved", conversationId: event.channel }])
);

const rosterMember = (
  conversationId: ExternalId,
  memberId: ExternalId,
  present: boolean
): ChatChangeOf<"ConversationMemberSet"> => ({
  _tag: "ConversationMemberSet",
  conversationId,
  memberId,
  present,
});

const refetchRoster = decoded(ConversationRefEvent, (event) =>
  followUpsOnly([
    { _tag: "FetchConversation", conversationId: event.channel },
    { _tag: "FetchRoster", conversationId: event.channel },
  ])
);

const selfLeft = decoded(ConversationLeftEvent, (event, context) =>
  changesOnly(
    context.authorizedMemberIds.flatMap((memberId) => [
      membership(event.channel, memberId, "left", event.event_ts),
      rosterMember(event.channel, memberId, false),
    ])
  )
);

const visibility = (closed: boolean) =>
  decoded(MemberConversationEvent, (event) =>
    changesOnly([
      membership(event.channel, event.user, "joined", event.event_ts, closed),
    ])
  );

const imCreated = decoded(ImCreatedEvent, (event) =>
  changesOnly(
    conversationChanges(
      { ...event.channel, is_im: true },
      event.user,
      tsToDate(event.event_ts)
    )
  )
);

const historyChanged = decoded(HistoryChangedEvent, (event) =>
  followUpsOnly(
    event.channel === undefined
      ? [{ _tag: "ReconcileAll" }]
      : [{ _tag: "ReconcileConversation", conversationId: event.channel }]
  )
);

const idChanged = decoded(ChannelIdChangedEvent, (event) => ({
  changes: [
    { _tag: "ConversationRemoved", conversationId: event.old_channel_id },
  ],
  followUps: [
    { _tag: "FetchConversation", conversationId: event.new_channel_id },
    { _tag: "ReconcileConversation", conversationId: event.new_channel_id },
  ],
}));

const memberJoined = decoded(MemberConversationEvent, (event, context) => ({
  changes: [
    membership(event.channel, event.user, "joined", event.event_ts),
    rosterMember(event.channel, event.user, true),
  ],
  followUps: context.authorizedMemberIds.includes(event.user)
    ? [{ _tag: "FetchConversation", conversationId: event.channel }]
    : [],
}));

const memberLeft = decoded(MemberConversationEvent, (event) =>
  changesOnly([
    membership(event.channel, event.user, "left", event.event_ts),
    rosterMember(event.channel, event.user, false),
  ])
);

const marked = decoded(ConversationMarkedEvent, (event, context) =>
  changesOnly(
    isUnreadTs(event.ts)
      ? []
      : context.authorizedMemberIds.map((memberId) => ({
          _tag: "ReadCursorSet",
          conversationId: event.channel,
          memberId,
          messageId: event.ts,
          at: tsToDate(event.ts),
          rewind: false,
        }))
  )
);

const threadMarked = decoded(ThreadMarkedEvent, ({ subscription }, context) =>
  changesOnly(
    isUnreadTs(subscription.last_read)
      ? []
      : context.authorizedMemberIds.map((memberId) => ({
          _tag: "ThreadStateSet",
          conversationId: subscription.channel,
          rootId: subscription.thread_ts,
          memberId,
          lastRead: {
            messageId: subscription.last_read,
            at: tsToDate(subscription.last_read),
          },
          rewind: false,
          source: "provider",
        }))
  )
);

const threadSubscription = (following: boolean) =>
  decoded(ThreadSubscriptionEvent, ({ subscription }, context) =>
    changesOnly(
      context.authorizedMemberIds.map((memberId) => ({
        _tag: "ThreadStateSet",
        conversationId: subscription.channel,
        rootId: subscription.thread_ts,
        memberId,
        following,
        lastRead: null,
        rewind: false,
        source: "provider",
      }))
    )
  );

export const CONVERSATION_EVENTS: Readonly<Record<string, EventHandler>> = {
  channel_created: created,
  channel_rename: refetch,
  channel_archive: refetch,
  channel_unarchive: refetch,
  channel_shared: refetchRoster,
  channel_unshared: refetchRoster,
  shared_channel_invite_accepted: refetchRoster,
  group_rename: refetch,
  group_archive: refetch,
  group_unarchive: refetch,
  channel_deleted: removed,
  group_deleted: removed,
  channel_left: selfLeft,
  group_left: selfLeft,
  group_open: visibility(false),
  group_close: visibility(true),
  im_open: visibility(false),
  im_close: visibility(true),
  im_created: imCreated,
  mpim_open: visibility(false),
  mpim_close: visibility(true),
  channel_history_changed: historyChanged,
  group_history_changed: historyChanged,
  im_history_changed: historyChanged,
  channel_marked: marked,
  group_marked: marked,
  im_marked: marked,
  mpim_marked: marked,
  thread_marked: threadMarked,
  thread_subscribed: threadSubscription(true),
  thread_unsubscribed: threadSubscription(false),
  channel_id_changed: idChanged,
  member_joined_channel: memberJoined,
  member_left_channel: memberLeft,
};
