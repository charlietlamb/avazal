import { ContextMenu } from "@avazal/ui/components/overlays/context-menu";
import type { ReactNode } from "react";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenuContent } from "@/components/chat/message-menu/message-menu-content";
import { MessageMenuItems } from "@/components/chat/message-menu/message-menu-items";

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
      <MessageMenuContent>
        <MessageMenuItems />
      </MessageMenuContent>
    </ContextMenu>
  );
}
