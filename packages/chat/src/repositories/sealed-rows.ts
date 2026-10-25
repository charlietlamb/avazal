import {
  nullable,
  sealedJson,
  sealedRow,
  sealedText,
} from "@avazal/crypto/sealed-column";
import {
  chatConversation,
  chatDraft,
  chatFile,
  chatMember,
  chatMessage,
  chatOrg,
  chatPreferences,
  chatUsergroup,
  chatWorkspace,
} from "@avazal/db/schema";
import { ConversationProperties, ProfileField } from "@avazal/schema/chat";
import {
  AppAuthor,
  Attachment,
  SystemEvent,
} from "@avazal/schema/chat-message";
import { RichText } from "@avazal/schema/chat-rich-text";
import { Schema } from "effect";

const optionalText = nullable(sealedText);

const MessageContent = Schema.Struct({
  content: RichText,
  attachments: Schema.Array(Attachment),
  appProfile: Schema.NullOr(AppAuthor),
  system: Schema.NullOr(SystemEvent),
});

export const sameMessageContent = Schema.equivalence(MessageContent);

export const messageCells = sealedRow(chatMessage, {
  content: sealedJson(MessageContent.fields.content),
  attachments: sealedJson(MessageContent.fields.attachments),
  appProfile: nullable(sealedJson(AppAuthor)),
  system: nullable(sealedJson(SystemEvent)),
});

export const draftCells = sealedRow(chatDraft, {
  content: sealedJson(RichText),
});

export const conversationCells = sealedRow(chatConversation, {
  name: optionalText,
  topic: optionalText,
  purpose: optionalText,
  properties: sealedJson(ConversationProperties),
});

export const memberCells = sealedRow(chatMember, {
  name: sealedText,
  displayName: optionalText,
  title: optionalText,
  email: optionalText,
  avatarUrl: optionalText,
  pronouns: optionalText,
  fields: sealedJson(Schema.Array(ProfileField)),
});

export const usergroupCells = sealedRow(chatUsergroup, {
  handle: sealedText,
  name: sealedText,
  description: optionalText,
});

export const fileCells = sealedRow(chatFile, {
  name: sealedText,
  title: optionalText,
  urlPrivate: optionalText,
  thumbUrl: optionalText,
});

export const orgCells = sealedRow(chatOrg, {
  name: sealedText,
  domain: optionalText,
  iconUrl: optionalText,
});

export const workspaceCells = sealedRow(chatWorkspace, {
  name: sealedText,
  domain: optionalText,
  iconUrl: optionalText,
});

export const preferencesCells = sealedRow(chatPreferences, {
  preferences: sealedJson(Schema.Unknown),
});

export const messageRowId = (row: {
  readonly conversationId: string;
  readonly externalId: string;
}) => `${row.conversationId}/${row.externalId}`;

export const workspaceRowId = (row: {
  readonly externalId: string;
  readonly workspaceId: string;
}) => `${row.workspaceId}/${row.externalId}`;

export const draftRowId = (row: {
  readonly accountId: string;
  readonly conversationId: string;
  readonly threadRootId: string;
}) => `${row.accountId}/${row.conversationId}/${row.threadRootId}`;
