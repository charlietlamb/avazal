import {
  DropdownMenu,
  DropdownMenuContent,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useMessage } from "@/components/chat/message/message-context";
import { MessageMenuItems } from "@/components/chat/message-menu/message-menu-items";
import type { PointAnchor } from "@/components/chat/message-menu/point-anchor";
import { runMenuShortcut } from "@/components/chat/shell/run-menu-shortcut";

export function MessageContextMenu({
  anchor,
}: {
  readonly anchor: PointAnchor;
}) {
  const { actions, state } = useMessage();
  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(next) => actions?.setOverlay("context", next)}
      open={state.overlay === "context"}
    >
      <DropdownMenuContent
        anchor={anchor}
        className="w-65 p-1"
        onKeyDown={runMenuShortcut}
        sideOffset={2}
      >
        <MessageMenuItems />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
