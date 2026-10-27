import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import type { KeyboardEvent, ReactNode } from "react";
import { MoreIcon } from "@/components/chat/chat-icons";
import { HOVER_BAR_BUTTON } from "@/components/chat/message/hover-bar-button";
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
      <DropdownMenuTrigger
        aria-label="More actions"
        className={HOVER_BAR_BUTTON}
      >
        <MoreIcon />
      </DropdownMenuTrigger>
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
