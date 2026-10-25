import {
  SidebarProvider,
  useSidebar,
} from "@avazal/ui/components/ui/sidebar-provider";
import { type ComponentProps, useEffect, useEffectEvent } from "react";
import { useCommandMenuOpen } from "@/command-menu/command-menu-state";
import { desktop } from "@/lib/desktop";
import { ownsItsKeys } from "@/lib/owns-its-keys";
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

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        ownsItsKeys(event.target) ||
        shellCommandFor(event) !== SIDEBAR_TOGGLE
      ) {
        return;
      }
      if (toggle()) {
        event.preventDefault();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const stopMenu = desktop?.on("command", (id) => {
      if (id === SIDEBAR_TOGGLE) {
        toggle();
      }
    });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      stopMenu?.();
    };
  }, []);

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
