import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import type { ReactNode } from "react";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { ThreadTabs } from "@/components/shell/thread-tabs";

export function AppTabBar({
  activeId,
  end,
}: {
  readonly activeId: string | null;
  readonly end?: ReactNode;
}) {
  const { open, isMobile } = useSidebar();
  return (
    <header className="flex h-11 shrink-0 items-center gap-0.5 border-border border-b px-2">
      {open && !isMobile ? null : <SidebarToggle />}
      <ThreadTabs activeId={activeId} />
      <div className="ml-auto flex min-w-0 shrink-0 items-center gap-1 pl-2">
        {end}
      </div>
    </header>
  );
}
