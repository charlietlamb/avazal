import { Schema } from "effect";

export const ChatProviderId = Schema.Literal("slack", "teams", "sandbox");
export type ChatProviderId = typeof ChatProviderId.Type;

export const ExternalId = Schema.String.pipe(
  Schema.minLength(1),
  Schema.brand("ExternalId")
);
export type ExternalId = typeof ExternalId.Type;

export const ChatWorkspaceId = Schema.TemplateLiteral(
  "chws_",
  Schema.String
).pipe(Schema.brand("ChatWorkspaceId"));
export type ChatWorkspaceId = typeof ChatWorkspaceId.Type;

export const ChatAccountId = Schema.TemplateLiteral(
  "chac_",
  Schema.String
).pipe(Schema.brand("ChatAccountId"));
export type ChatAccountId = typeof ChatAccountId.Type;

export const ConversationId = Schema.TemplateLiteral(
  "chcv_",
  Schema.String
).pipe(Schema.brand("ConversationId"));
export type ConversationId = typeof ConversationId.Type;

export const toExternalId = Schema.decodeUnknownSync(ExternalId);
export const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);
export const toAccountId = Schema.decodeUnknownSync(ChatAccountId);
export const toConversationId = Schema.decodeUnknownSync(ConversationId);
