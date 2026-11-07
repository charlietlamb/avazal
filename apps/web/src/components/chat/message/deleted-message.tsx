import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import { TrashIcon } from "@/components/chat/chat-icons";
import { ThreadSummary } from "@/components/chat/threads/thread-summary";

export function DeletedMessage({
  className,
  message,
}: {
  readonly className: string;
  readonly message: ChatMessage;
}) {
  return (
    <div className={cn("flex gap-2.5", className)}>
      <span className="flex h-5 shrink-0 items-center justify-center text-ink-subtle">
        <span className="flex w-9 justify-center">
          <TrashIcon />
        </span>
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-ink-subtle text-label">This message was deleted.</p>
        <ThreadSummary message={message} />
      </div>
    </div>
  );
}
