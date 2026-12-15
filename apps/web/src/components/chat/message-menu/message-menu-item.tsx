import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { useMessage } from "@/components/chat/message/message-context";
import { MESSAGE_MENU_ROW } from "@/components/chat/message-menu/message-menu-styles";

export function MessageMenuItem({
  children,
  className,
  onSelect,
  shortcut,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly onSelect: () => void;
  readonly shortcut?: string;
}) {
  const { actions } = useMessage();
  return (
    <DropdownMenuItem
      className={cn(MESSAGE_MENU_ROW, className)}
      data-shortcut={shortcut}
      onClick={() => {
        actions?.closeOverlay();
        onSelect();
      }}
    >
      {children}
    </DropdownMenuItem>
  );
}
