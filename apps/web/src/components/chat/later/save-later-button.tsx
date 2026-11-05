import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import { useLater } from "@/chat/later/use-later";
import { messageKeyOf } from "@/chat/messages/message-key";
import { useSlackSession } from "@/chat/channels/use-slack-actions";
import { SaveForLaterIcon } from "@/components/chat/chat-icons";
import { MessageBarTooltip } from "@/components/chat/message/hover-bar/message-bar-tooltip";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function SaveLaterButton({
  className,
  message,
}: {
  readonly className: string;
  readonly message: ChatMessage;
}) {
  const { workspaceId } = useChatDirectory();
  const later = useLater(workspaceId);
  const syncsWithSlack = useSlackSession() !== null;
  const saved = later.isSaved(message);
  const label = saved ? "Remove from Later" : "Save for later";
  return (
    <MessageBarTooltip
      hint={syncsWithSlack ? "Syncs with Slack" : "Only in Avazal"}
      label={label}
      shortcut="A"
    >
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
