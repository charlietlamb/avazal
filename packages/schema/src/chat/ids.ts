import { Schema } from "effect";
import { PrefixedId, withoutControl } from "../ids/prefixed-id";

export const ChatProviderId = Schema.Literal("slack", "teams", "sandbox");
export type ChatProviderId = typeof ChatProviderId.Type;

export const ExternalId = Schema.String.pipe(
  Schema.minLength(1),
  withoutControl,
  Schema.brand("ExternalId")
);
export type ExternalId = typeof ExternalId.Type;

export const ChatWorkspaceId = PrefixedId(
  "chws_",
  "ChatWorkspaceId",
  "Connected Slack workspace"
);
export type ChatWorkspaceId = typeof ChatWorkspaceId.Type;

export const ChatAccountId = PrefixedId(
  "chac_",
  "ChatAccountId",
  "Your account in a chat workspace"
);
export type ChatAccountId = typeof ChatAccountId.Type;

export const ConversationId = PrefixedId(
  "chcv_",
  "ConversationId",
  "Slack channel or DM"
);
export type ConversationId = typeof ConversationId.Type;

export const toExternalId = Schema.decodeUnknownSync(ExternalId);
export const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);
export const toAccountId = Schema.decodeUnknownSync(ChatAccountId);
export const toConversationId = Schema.decodeUnknownSync(ConversationId);
