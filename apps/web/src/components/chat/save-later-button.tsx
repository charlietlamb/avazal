import type { ChatMessage } from "@avazal/schema/chat-message";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/tooltip";
import { cn } from "@avazal/ui/lib/utils";
import { messageKeyOf } from "@/chat/message-key";
import { useLater } from "@/chat/use-later";
import { useChatDirectory } from "@/components/chat/chat-context";
import { SaveForLaterIcon } from "@/components/chat/chat-icons";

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
    <Tooltip>
      <TooltipTrigger
        aria-label={label}
        aria-pressed={saved}
        className={cn(className, saved && "text-ink [&_path]:fill-current")}
        onClick={() =>
          saved ? later.remove(messageKeyOf(message)) : later.save(message)
        }
      >
        <SaveForLaterIcon />
      </TooltipTrigger>
      <TooltipContent className="flex-col items-start gap-0.5 px-2 py-1.5">
        <span className="font-medium">{label}</span>
        <span className="text-2xs text-ink-faint">Only in Avazal</span>
      </TooltipContent>
    </Tooltip>
  );
}
