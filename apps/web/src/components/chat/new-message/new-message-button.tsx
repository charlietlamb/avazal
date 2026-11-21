import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { KbdKeys } from "@avazal/ui/components/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { openNewMessage } from "@/chat/channels/new-message-dialog";
import { ComposeIcon } from "@/components/icons/app-icons";
import { useFirstKeysOf } from "@/keyboard/keyboard-store";

export function NewMessageButton() {
  const keys = useFirstKeysOf(["chat.newMessage"]);
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <IconButton
            aria-label="New message"
            className="[&_svg]:size-4"
            data-design="nav-compose"
            look="header"
            onClick={openNewMessage}
          />
        }
      >
        <ComposeIcon />
      </TooltipTrigger>
      <TooltipContent>
        New message
        <KbdKeys keys={keys} />
      </TooltipContent>
    </Tooltip>
  );
}
