import {
  SidebarProvider,
  useSidebar,
} from "@avazal/ui/components/ui/sidebar-provider";
import { useKeymap } from "@avazal/ui/hooks/use-keymap";
import { type ComponentProps, useEffect, useEffectEvent } from "react";
import { useCommandMenuOpen } from "@/command-menu/command-menu-state";
import { desktop } from "@/lib/desktop";
import { handledElsewhere } from "@/lib/owns-its-keys";
import { shellCommandFor } from "@/mail/keymap";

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

  useKeymap((event) => shellCommandFor(event) === SIDEBAR_TOGGLE && toggle(), {
    ignore: handledElsewhere,
  });

  useEffect(
    () =>
      desktop?.on("command", (id) => {
        if (id === SIDEBAR_TOGGLE) {
          toggle();
        }
      }),
    []
  );

  return null;
}

export function AppSidebarProvider({
  children,
  ...props
}: ComponentProps<typeof SidebarProvider>) {
  return (
    <SidebarProvider {...props}>
      <SidebarShortcut />
      {children}
    </SidebarProvider>
  );
}
