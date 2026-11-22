import {
  DropdownMenuItem,
  DropdownMenuShortcut,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_ICON } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { ArrowOutIcon } from "@/components/chat/chat-icons";
import { PaneGlyph } from "@/components/tabs/tab-icons";
import { openInNewTab } from "@/panes/open-in-new-tab";
import { animateLayout } from "@/panes/pane-motion";
import { usePaneRoom } from "@/panes/pane-room";
import { openPane, usePaneLayout } from "@/panes/pane-store";

function Item({
  children,
  disabled = false,
  icon,
  onClick,
  shortcut,
}: {
  readonly children: ReactNode;
  readonly disabled?: boolean;
  readonly icon: ReactNode;
  readonly onClick: () => void;
  readonly shortcut?: string;
}) {
  return (
    <DropdownMenuItem disabled={disabled} onClick={onClick}>
      <span className={cn(MENU_ICON, "flex items-center justify-center")}>
        {icon}
      </span>
      {children}
      {shortcut === undefined ? null : (
        <DropdownMenuShortcut>{shortcut}</DropdownMenuShortcut>
      )}
    </DropdownMenuItem>
  );
}

/* Right-click on a place: keep where you are and open it beside or behind. */
export function OpenElsewhereItems({
  href,
  origin = null,
}: {
  readonly href: string;
  readonly origin?: Element | null;
}) {
  const room = usePaneRoom(usePaneLayout());
  return (
    <>
      <Item icon={<ArrowOutIcon />} onClick={() => openInNewTab(href)}>
        Open in new tab
      </Item>
      <Item
        disabled={room !== "open"}
        icon={<PaneGlyph />}
        onClick={() => animateLayout(() => openPane(href, origin))}
        shortcut="⌥Click"
      >
        Open in new pane
      </Item>
    </>
  );
}
