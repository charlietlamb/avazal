import type { Conversation } from "@avazal/schema/chat/chat";
import { chatKeys } from "@/chat/data/chat-keys";

export const featuredWorkflowsKey = (conversation: Conversation) =>
  chatKeys.featuredWorkflows(conversation.workspaceId, conversation.id);
