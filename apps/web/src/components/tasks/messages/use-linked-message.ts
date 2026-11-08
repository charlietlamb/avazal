import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { linkedMessage } from "@/tasks/links/linked-message";

export function useLinkedMessage(ref: TaskRef) {
  return linkedMessage(ref, useChatDirectory().conversations);
}
