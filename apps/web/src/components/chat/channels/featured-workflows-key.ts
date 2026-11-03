import type { Conversation } from "@avazal/schema/chat";
import { workspaceKey } from "@/chat/chat-queries";

export const featuredWorkflowsKey = (conversation: Conversation) =>
  [
    ...workspaceKey(conversation.workspaceId),
    "featured-workflows",
    conversation.id,
  ] as const;
