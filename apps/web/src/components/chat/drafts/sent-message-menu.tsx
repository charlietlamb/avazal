import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { iconButtonVariants } from "@avazal/ui/lib/styles/buttons/icon-button-variants";
import { DotsIcon } from "@/components/chat/chat-icons";
import { useMessageActions } from "@/components/chat/message/message-actions-context";
import { useServiceLabel } from "@/components/chat/shell/chat-context";

export function SentMessageMenu({
  message,
}: {
  readonly message: ChatMessage;
}) {
  const value = useMessageActions();
  const provider = useServiceLabel();
  if (value === null) {
    return null;
  }
  const { actions } = value;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label="More actions"
        className={iconButtonVariants({ size: "sm", variant: "secondary" })}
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
