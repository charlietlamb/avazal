import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { useResizableLayout } from "@avazal/ui/components/ui/resizable";
import {
  SidebarProvider,
  useSidebar,
} from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { type ComponentProps, useEffect, useEffectEvent } from "react";
import { useCommandKeys } from "@/keyboard/use-command-keys";
import { desktop } from "@/lib/desktop/desktop";
import { useShowTabs } from "@/tabs/bar/use-show-tabs";
import { useShownBlankTab } from "@/tabs/store/tab-store";

const SIDEBAR_TOGGLE = "sidebar.toggle";

function SidebarShortcut(): null {
  const { toggleSidebar } = useSidebar();

  const handleDesktopToggle = useEffectEvent(() => toggleSidebar());

  const { inPane } = usePaneScope();
  useCommandKeys(
    {
      "sidebar.toggle": () => {
        toggleSidebar();
        return true;
      },
    },
    {
      anyPane: true,
      capture: true,
      enabled: !inPane,
      stop: true,
    }
  );

  useEffect(() => {
    if (inPane || desktop === null) {
      return;
    }
    const unsubscribe = desktop.on("command", (id) => {
      if (id === SIDEBAR_TOGGLE) {
        handleDesktopToggle();
      }
    });
    return () => unsubscribe();
  }, [inPane]);

  return null;
}

export function AppSidebarProvider({
  children,
  ...props
}: ComponentProps<typeof SidebarProvider>) {
  const blank = useShownBlankTab();
  const showTabs = useShowTabs();
  const { defaultLayout, onLayoutChanged } = useResizableLayout({
    id: "avazal:app-sidebar",
    panelIds: ["sidebar", "main"],
    onlySaveAfterUserInteractions: true,
  });
  return (
    <SidebarProvider
      className="h-svh min-h-0 bg-background text-xs"
      data-tabs-hidden={showTabs ? undefined : ""}
      defaultLayout={defaultLayout}
      onLayoutChanged={onLayoutChanged}
      {...props}
    >
      <SidebarShortcut />
      <SidebarItem.Selection value={blank === null}>
        {children}
      </SidebarItem.Selection>
    </SidebarProvider>
  );
}
