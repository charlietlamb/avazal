import type { ChatChange } from "@avazal/chat/domain/changes";
import type { ChatFollowUp } from "@avazal/chat/ports/chat-provider-types";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { Option, Schema } from "effect";
import {
  MessageDeletedEvent,
  MessageEnvelope,
  MessageEvent,
  MessageWrapperEvent,
} from "../../schemas/events/inner-events";
import type { SlackMessage } from "../../schemas/messages/message";
import { messageChanges } from "../history/from-history";
import { isReply } from "../history/thread";
import { toId } from "../ids";
import { tsToDate } from "../ts";
import { changesOnly, decoded, type EventHandler } from "./event-handler";

const decodeEnvelope = Schema.decodeUnknownOption(MessageEnvelope);

const repliesFollowUp = (
  conversationId: ExternalId,
  message: SlackMessage
): readonly ChatFollowUp[] => {
  const rootId = isReply(message) ? toId(message.thread_ts) : null;
  return rootId === null
    ? []
    : [{ _tag: "FetchReplies", conversationId, rootId }];
};

const isEmptyReactions = (change: ChatChange) =>
  change._tag === "ReactionsReplaced" && change.reactions.length === 0;

const CONVERSATION_STATE_SUBTYPES: ReadonlySet<string> = new Set([
  "channel_topic",
  "group_topic",
  "channel_purpose",
  "group_purpose",
  "channel_name",
  "group_name",
  "channel_archive",
  "group_archive",
  "channel_unarchive",
  "group_unarchive",
  "channel_convert_to_private",
  "channel_convert_to_public",
  "channel_posting_permissions",
]);

const conversationFollowUp = (
  conversationId: ExternalId,
  message: SlackMessage
): readonly ChatFollowUp[] =>
  CONVERSATION_STATE_SUBTYPES.has(message.subtype ?? "")
    ? [{ _tag: "FetchConversation", conversationId }]
    : [];

const posted = decoded(MessageEvent, (event) => ({
  changes: messageChanges(event.channel, event),
  followUps: [
    ...repliesFollowUp(event.channel, event),
    ...conversationFollowUp(event.channel, event),
  ],
}));

const contentChanged = (
  message: SlackMessage,
  previous: SlackMessage | undefined
) =>
  previous !== undefined &&
  (message.text !== previous.text ||
    JSON.stringify(message.blocks) !== JSON.stringify(previous.blocks));

const botEditedAt = (event: typeof MessageWrapperEvent.Type): Date | null =>
  event.message.bot_id !== undefined &&
  event.message.edited === undefined &&
  event.event_ts !== undefined &&
  contentChanged(event.message, event.previous_message)
    ? tsToDate(event.event_ts)
    : null;

const withEditedAt =
  (editedAt: Date | null) =>
  (change: ChatChange): ChatChange =>
    editedAt !== null &&
    change._tag === "MessageUpserted" &&
    change.message.editedAt === null
      ? { ...change, message: { ...change.message, editedAt } }
      : change;

const wrapped = decoded(MessageWrapperEvent, (event) =>
  changesOnly(
    messageChanges(event.channel, event.message)
      .filter((change) => !isEmptyReactions(change))
      .map(withEditedAt(botEditedAt(event)))
  )
);

const deleted = decoded(MessageDeletedEvent, (event) =>
  changesOnly([
    {
      _tag: "MessageDeleted",
      conversationId: event.channel,
      messageId: event.deleted_ts,
      deletedAt: tsToDate(event.event_ts),
    },
  ])
);

const HIDDEN_SUBTYPES: ReadonlyMap<string, EventHandler> = new Map([
  ["message_changed", wrapped],
  ["message_replied", wrapped],
  ["message_deleted", deleted],
]);

const handlerFor = (raw: unknown): EventHandler =>
  decodeEnvelope(raw).pipe(
    Option.map(
      (envelope) =>
        HIDDEN_SUBTYPES.get(envelope.subtype ?? "") ??
        (envelope.message === undefined ? posted : wrapped)
    ),
    Option.getOrElse(() => posted)
  );

export const messageEvent: EventHandler = (raw, context) =>
  handlerFor(raw)(raw, context);
