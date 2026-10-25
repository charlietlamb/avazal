import type { ChatChange } from "@avazal/chat/changes";
import type { ChatFollowUp } from "@avazal/chat/chat-provider";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { Option, Schema } from "effect";
import {
  MessageDeletedEvent,
  MessageEnvelope,
  MessageEvent,
  MessageWrapperEvent,
} from "../schemas/inner-events";
import type { SlackMessage } from "../schemas/message";
import { changesOnly, decoded, type EventHandler } from "./event-handler";
import { messageChanges } from "./from-history";
import { toId } from "./ids";
import { isReply } from "./thread";
import { tsToDate } from "./ts";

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

const posted = decoded(MessageEvent, (event) => ({
  changes: messageChanges(event.channel, event),
  followUps: repliesFollowUp(event.channel, event),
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

const HIDDEN_SUBTYPES: Readonly<Record<string, EventHandler>> = {
  message_changed: wrapped,
  message_replied: wrapped,
  message_deleted: deleted,
};

const handlerFor = (raw: unknown): EventHandler =>
  decodeEnvelope(raw).pipe(
    Option.map(
      (envelope) =>
        HIDDEN_SUBTYPES[envelope.subtype ?? ""] ??
        (envelope.message === undefined ? posted : wrapped)
    ),
    Option.getOrElse(() => posted)
  );

export const messageEvent: EventHandler = (raw, context) =>
  handlerFor(raw)(raw, context);
