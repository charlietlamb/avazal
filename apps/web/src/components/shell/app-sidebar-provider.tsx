import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import {
  SidebarProvider,
  useSidebar,
} from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { type ComponentProps, useEffect, useEffectEvent } from "react";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import { useCommandMenuOpen } from "@/command-menu/command-menu-state";
import { desktop } from "@/lib/desktop/desktop";
import { handledElsewhere } from "@/lib/input/owns-its-keys";
import { shellCommandFor } from "@/mail/commands/keymap";
import { useShownBlankTab } from "@/tabs/store/tab-store";

const SIDEBAR_TOGGLE = "sidebar.toggle";

function SidebarShortcut(): null {
  const { toggleSidebar } = useSidebar();
  const commandMenuOpen = useCommandMenuOpen();

  const toggle = useEffectEvent((): boolean => {
    if (commandMenuOpen) {
      return false;
    }
    toggleSidebar();
    return true;
  });

  const { inPane } = usePaneScope();
  useKeymap((event) => shellCommandFor(event) === SIDEBAR_TOGGLE && toggle(), {
    anyPane: true,
    enabled: !inPane,
    ignore: handledElsewhere,
  });

  useEffect(
    () =>
      inPane
        ? undefined
        : desktop?.on("command", (id) => {
            if (id === SIDEBAR_TOGGLE) {
              toggle();
            }
          }),
    [inPane]
  );

  return null;
}

export function AppSidebarProvider({
  children,
  ...props
}: ComponentProps<typeof SidebarProvider>) {
  const blank = useShownBlankTab();
  const { showTabs } = useChatPreferences().preferences;
  return (
    <SidebarProvider data-tabs-hidden={showTabs ? undefined : ""} {...props}>
      <SidebarShortcut />
      <SidebarItem.Selection value={blank === null}>
        {children}
      </SidebarItem.Selection>
    </SidebarProvider>
  );
}
