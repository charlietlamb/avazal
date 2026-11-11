import {
  ContextMenu,
  ContextMenuTrigger,
} from "@avazal/ui/components/overlays/context-menu";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
} from "@avazal/ui/components/overlays/dropdown-menu";
import type { ReactNode } from "react";
import { copyWithNotice } from "@/components/chat/feedback/chat-toasts";
import type { TabView } from "@/components/tabs/tab-views";
import { usePaneRoom } from "@/panes/pane-room";
import { openPane, usePaneLayout } from "@/panes/pane-store";
import type { TabActions } from "@/tabs/navigation/use-tab-actions";
import { useTabHref } from "@/tabs/navigation/use-tab-href";
import type { OpenTab } from "@/tabs/store/tab-schema";
import { useOpenTabs } from "@/tabs/store/tab-store";

export function TabContextMenu({
  actions,
  children,
  tab,
  view,
}: {
  readonly actions: TabActions;
  readonly children: ReactNode;
  readonly tab: OpenTab;
  readonly view: TabView;
}) {
  const tabs = useOpenTabs();
  const href = useTabHref();
  const last = tabs.at(-1)?.id === tab.id;
  const paneLimit = usePaneRoom(usePaneLayout()) !== "open";
  const copyLink = () =>
    copyWithNotice(
      `tab-link:${tab.id}`,
      "Link copied",
      new URL(href(tab), window.location.origin).href
    );
  return (
    <ContextMenu>
      <ContextMenuTrigger className="contents">{children}</ContextMenuTrigger>
      <DropdownMenuContent className="w-60" data-design="tab-context-menu">
        <DropdownMenuItem onClick={() => actions.close(tab.id)}>
          Close tab
          <DropdownMenuShortcut>⌘W</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={tabs.length < 2}
          onClick={() => actions.closeOthers(tab.id)}
        >
          Close other tabs
          <DropdownMenuShortcut>⌥⌘W</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={last}
          onClick={() => actions.closeRight(tab.id)}
        >
          Close tabs to the right
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={paneLimit}
          onClick={() => openPane(href(tab))}
        >
          Open in a new pane
          <DropdownMenuShortcut>⌥Click</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={copyLink}>Copy link</DropdownMenuItem>
        {view.markRead === null ? null : (
          <DropdownMenuItem onClick={view.markRead}>
            Mark as read
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </ContextMenu>
  );
}
