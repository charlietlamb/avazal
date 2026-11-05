import type { TaskRef } from "@avazal/schema/tasks";
import { useChatDirectory } from "@/components/chat/chat-context";
import { linkedMessage } from "@/tasks/linked-message";

export function useLinkedMessage(ref: TaskRef) {
  return linkedMessage(ref, useChatDirectory().conversations);
}
