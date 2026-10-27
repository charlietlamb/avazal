import type { ChatMessage } from "@avazal/schema/chat-message";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { useChatDirectory } from "@/components/chat/chat-context";
import { DotsIcon } from "@/components/chat/chat-icons";
import { useMessageActions } from "@/components/chat/message-actions-context";
import { ROW_ICON_BUTTON } from "@/components/chat/row-button-styles";

export function SentMessageMenu({
  message,
}: {
  readonly message: ChatMessage;
}) {
  const value = useMessageActions();
  const provider = useChatDirectory().capabilities?.linkOut?.label ?? null;
  if (value === null) {
    return null;
  }
  const { actions } = value;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label="More actions"
        className={cn(ROW_ICON_BUTTON, "text-ink-secondary")}
      >
        <DotsIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem onClick={() => actions.copyLink(message)}>
          Copy link
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => actions.copyText(message)}>
          Copy text
        </DropdownMenuItem>
        {provider === null ? null : (
          <DropdownMenuItem onClick={() => actions.openInProvider(message)}>
            Open in {provider}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
