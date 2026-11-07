import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import { messageKeyOf } from "@/chat/message-key";
import { useLater } from "@/chat/use-later";
import { useChatDirectory } from "@/components/chat/chat-context";
import { SaveForLaterIcon } from "@/components/chat/chat-icons";
import { MessageBarTooltip } from "@/components/chat/message/message-bar-tooltip";

export function SaveLaterButton({
  className,
  message,
}: {
  readonly className: string;
  readonly message: ChatMessage;
}) {
  const { workspaceId } = useChatDirectory();
  const later = useLater(workspaceId);
  const saved = later.isSaved(message);
  const label = saved ? "Remove from Later" : "Save for later";
  return (
    <MessageBarTooltip label={label} shortcut="A">
      <button
        aria-label={label}
        aria-pressed={saved}
        className={cn(className, saved && "text-ink [&_path]:fill-current")}
        onClick={() =>
          saved ? later.remove(messageKeyOf(message)) : later.save(message)
        }
        type="button"
      >
        <SaveForLaterIcon />
      </button>
    </MessageBarTooltip>
  );
}
