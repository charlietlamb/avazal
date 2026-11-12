import { Schema } from "effect";
import { ExternalId } from "../../chat/ids";

export const WorkspaceTarget = { workspaceId: Schema.String } as const;

export const ConversationTarget = {
  ...WorkspaceTarget,
  conversationId: ExternalId,
} as const;
