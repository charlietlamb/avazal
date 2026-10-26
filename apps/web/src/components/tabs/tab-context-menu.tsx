import {
  ContextMenu,
  ContextMenuTrigger,
} from "@avazal/ui/components/context-menu";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
} from "@avazal/ui/components/dropdown-menu";
import type { ReactNode } from "react";
import { showChatNotice } from "@/chat/chat-toasts";
import type { TabView } from "@/components/tabs/tab-view";
import type { OpenTab } from "@/tabs/tab-model";
import { useOpenTabs } from "@/tabs/tab-store";
import type { TabActions } from "@/tabs/use-tab-actions";
import { useTabHref } from "@/tabs/use-tab-href";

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
  const copyLink = () =>
    navigator.clipboard
      .writeText(new URL(href(tab), window.location.origin).href)
      .then(() => showChatNotice(`tab-link:${tab.id}`, "Link copied"))
      .catch(() => undefined);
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
