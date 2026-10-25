import type { ChatChangeOf } from "@avazal/chat/changes";
import type { ExternalId } from "@avazal/schema/chat-ids";
import {
  ChannelIdChangedEvent,
  ConversationLeftEvent,
  ConversationObjectEvent,
  ConversationRefEvent,
  HistoryChangedEvent,
  ImCreatedEvent,
  MemberConversationEvent,
} from "../schemas/inner-events";
import { conversationChanges, conversationFields } from "./conversation";
import {
  changesOnly,
  decoded,
  type EventHandler,
  followUpsOnly,
} from "./event-handler";
import { toId } from "./ids";
import { tsToDate } from "./ts";

type MembershipState = ChatChangeOf<"MembershipSet">["state"];

const membership = (
  conversationId: ExternalId,
  memberId: ExternalId,
  state: MembershipState,
  eventTs: string,
  closed?: boolean
): ChatChangeOf<"MembershipSet"> => ({
  _tag: "MembershipSet",
  conversationId,
  memberId,
  state,
  ...(closed === undefined ? {} : { closed }),
  at: tsToDate(eventTs),
});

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

const selfLeft = decoded(ConversationLeftEvent, (event, context) =>
  changesOnly(
    context.authorizedMemberIds.map((memberId) =>
      membership(event.channel, memberId, "left", event.event_ts)
    )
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

export const CONVERSATION_EVENTS: Readonly<Record<string, EventHandler>> = {
  channel_created: created,
  channel_rename: refetch,
  channel_archive: refetch,
  channel_unarchive: refetch,
  channel_shared: refetch,
  channel_unshared: refetch,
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
  channel_id_changed: idChanged,
  member_joined_channel: memberJoined,
  member_left_channel: memberLeft,
};
