import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MESSAGE_BAR_BUTTON } from "@avazal/ui/lib/popup";
import type { ReactNode } from "react";
import { MoreIcon } from "@/components/chat/chat-icons";
import { MessageBarTooltip } from "@/components/chat/message/hover-bar/message-bar-tooltip";
import { useMessage } from "@/components/chat/message/message-context";
import { runMenuShortcut } from "@/components/chat/shell/run-menu-shortcut";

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
        onKeyDown={runMenuShortcut}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
