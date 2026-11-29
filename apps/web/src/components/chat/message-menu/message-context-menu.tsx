import { ContextMenu } from "@avazal/ui/components/overlays/context-menu";
import { DropdownMenuContent } from "@avazal/ui/components/overlays/dropdown-menu";
import type { ReactNode } from "react";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenuItems } from "@/components/chat/message-menu/message-menu-items";
import { runMenuShortcut } from "@/components/chat/shell/run-menu-shortcut";

export function MessageContextMenu({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { actions, state } = useMessage();
  return (
    <ContextMenu
      disabled={actions === null || state.editing}
      onOpenChange={(next) => actions?.setOverlay("context", next)}
      open={state.overlay === "context"}
    >
      {children}
      <DropdownMenuContent className="w-65 p-1" onKeyDown={runMenuShortcut}>
        <MessageMenuItems />
      </DropdownMenuContent>
    </ContextMenu>
  );
}
