import type { ChatChange, ChatChangeOf } from "@avazal/chat/domain/changes";
import type {
  ConversationFields,
  ConversationKind,
  SharedState,
} from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { unescapeMrkdwn } from "@avazal/search/text/slack";
import type { SlackConversation } from "../../schemas/conversation";
import { nonEmpty, toId } from "../ids";
import { epochSecondsToDate, isTs, isUnreadTs, tsToDate } from "../ts";
import { conversationProperties } from "./conversation-properties";

const kind = (
  conversation: SlackConversation,
  self: ExternalId | null
): ConversationKind => {
  if (conversation.is_im === true) {
    return conversation.user === self ? "self" : "dm";
  }
  if (conversation.is_mpim === true) {
    return "group";
  }
  return conversation.is_private === true || conversation.is_group === true
    ? "private"
    : "channel";
};

const shared = (conversation: SlackConversation): SharedState => {
  if (conversation.is_pending_ext_shared === true) {
    return "pending";
  }
  return conversation.is_ext_shared === true ? "external" : "none";
};

const decodedText = (value: string | undefined): string | null => {
  const text = nonEmpty(value);
  return text === null ? null : unescapeMrkdwn(text);
};

const creatorOf = (conversation: SlackConversation) => ({
  ...(conversation.creator === undefined
    ? {}
    : { createdBy: toId(conversation.creator) }),
  ...(conversation.created === undefined || conversation.created === 0
    ? {}
    : { createdAt: epochSecondsToDate(conversation.created) }),
});

const isDirect = (conversation: SlackConversation) =>
  conversation.is_im === true || conversation.is_mpim === true;

export const conversationFields = (
  externalId: ExternalId,
  conversation: SlackConversation,
  self: ExternalId | null
): ConversationFields => ({
  externalId,
  kind: kind(conversation, self),
  name: isDirect(conversation) ? null : nonEmpty(conversation.name),
  topic: decodedText(conversation.topic?.value),
  purpose: decodedText(conversation.purpose?.value),
  dmMemberId: conversation.is_im === true ? toId(conversation.user) : null,
  shared: shared(conversation),
  archived: conversation.is_archived ?? false,
  readOnly: conversation.is_read_only ?? false,
  ...conversationProperties(conversation.properties),
  ...(conversation.is_general === undefined
    ? {}
    : { isGeneral: conversation.is_general }),
  ...creatorOf(conversation),
});

export const membershipSet = (
  conversationId: ExternalId,
  memberId: ExternalId,
  state: ChatChangeOf<"MembershipSet">["state"],
  at: Date,
  closed?: boolean
): ChatChangeOf<"MembershipSet"> => ({
  _tag: "MembershipSet",
  conversationId,
  memberId,
  state,
  ...(closed === undefined ? {} : { closed }),
  at,
});

const membership = (
  conversationId: ExternalId,
  conversation: SlackConversation,
  self: ExternalId,
  at: Date
): readonly ChatChange[] => {
  if (conversation.is_member === true || isDirect(conversation)) {
    return [
      membershipSet(
        conversationId,
        self,
        "joined",
        at,
        conversation.is_open === undefined ? undefined : !conversation.is_open
      ),
    ];
  }
  return conversation.is_member === false
    ? [membershipSet(conversationId, self, "left", at)]
    : [];
};

const readCursor = (
  conversationId: ExternalId,
  conversation: SlackConversation,
  self: ExternalId
): readonly ChatChange[] => {
  const lastRead = conversation.last_read;
  const messageId =
    lastRead === undefined ||
    (conversation.is_member === false && isUnreadTs(lastRead))
      ? null
      : toId(lastRead);
  return messageId === null || !isTs(messageId)
    ? []
    : [
        {
          _tag: "ReadCursorSet",
          conversationId,
          memberId: self,
          messageId,
          at: tsToDate(messageId),
          rewind: false,
        },
      ];
};

export const conversationChanges = (
  conversation: SlackConversation,
  self: ExternalId,
  at: Date
): readonly ChatChange[] => {
  const externalId = toId(conversation.id);
  if (externalId === null) {
    return [];
  }
  return [
    {
      _tag: "ConversationUpserted",
      conversation: conversationFields(externalId, conversation, self),
    },
    ...membership(externalId, conversation, self, at),
    ...readCursor(externalId, conversation, self),
  ];
};
