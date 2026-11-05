import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { MESSAGE_BAR_BUTTON } from "@avazal/ui/lib/popup";
import type { KeyboardEvent, ReactNode } from "react";
import { MoreIcon } from "@/components/chat/chat-icons";
import { MessageBarTooltip } from "@/components/chat/message/message-bar-tooltip";
import { useMessage } from "@/components/chat/message/message-context";

const runShortcut = (event: KeyboardEvent<HTMLElement>) => {
  if (event.metaKey || event.ctrlKey) {
    return;
  }
  const item = event.currentTarget.querySelector<HTMLElement>(
    `[data-shortcut="${CSS.escape(event.key.toLowerCase())}"]`
  );
  if (item !== null) {
    event.preventDefault();
    event.stopPropagation();
    item.click();
  }
};

export function MessageMenuRoot({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { actions, state } = useMessage();
  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(next) => actions?.setOverlay("menu", next)}
      open={state.overlay === "menu"}
    >
      <MessageBarTooltip label="More actions">
        <DropdownMenuTrigger
          aria-label="More actions"
          className={MESSAGE_BAR_BUTTON}
        >
          <MoreIcon />
        </DropdownMenuTrigger>
      </MessageBarTooltip>
      <DropdownMenuContent
        align="end"
        className="w-65 p-1"
        onKeyDown={runShortcut}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
