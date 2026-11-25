import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { usePendingThread } from "@/chat/composer/outbox/use-pending-thread";
import { useAgentsWorking } from "@/chat/realtime/use-realtime";
import { useMessage } from "@/components/chat/message/message-context";

const hasExtras = (message: ChatMessage, thread: ChatMessage["thread"]) =>
  message.files.length > 0 ||
  message.attachments.length > 0 ||
  message.reactions.length > 0 ||
  (thread?.replyCount ?? 0) > 0;

export function MessageContent({ children }: { readonly children: ReactNode }) {
  const { state } = useMessage();
  const thread = usePendingThread(state.message);
  const working = useAgentsWorking(
    state.message.conversationId,
    state.message.id
  );
  return (
    <div
      className={cn(
        "flex min-w-0 flex-1 flex-col [&>[data-message-header]+*]:mt-0 [&>[data-message-header]+:has([data-app-card])]:mt-2",
        (hasExtras(state.message, thread) || working || state.editing) &&
          "[&>:where(:not(:first-child))]:mt-1"
      )}
      data-message-content=""
    >
      {children}
    </div>
  );
}
