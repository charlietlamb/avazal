import { Button } from "@avazal/ui/components/button";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import type { ReactNode } from "react";
import { MoreIcon } from "@/components/mail/nav-icons";
import { PaneToggle } from "@/components/shell/pane-toggle";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { type OpenSend, ThreadTabs } from "@/components/shell/thread-tabs";
import { useRunCommand } from "@/mail/use-run-command";

export function AppTabBar({
  activeId,
  composing = false,
  end,
  home,
  more,
  send = null,
}: {
  readonly activeId: string | null;
  readonly composing?: boolean;
  readonly end?: ReactNode;
  readonly home?: ReactNode;
  readonly more?: ReactNode;
  readonly send?: OpenSend | null;
}) {
  const { open, isMobile } = useSidebar();
  const run = useRunCommand();
  return (
    <header
      className="flex h-11 shrink-0 items-center gap-0.5 border-border border-b-[0.5px] px-2"
      data-design="tab-bar"
    >
      {open && !isMobile ? null : <SidebarToggle />}
      {home}
      <ThreadTabs activeId={activeId} composing={composing} send={send} />
      <div className="flex-1" />
      <div className="flex min-w-0 shrink-0 items-center gap-0.5">
        {end}
        {more ?? (
          <Button
            aria-label="More"
            className="text-icon"
            onClick={() => run("menu.toggle")}
            size="mail-icon"
            variant="ghost"
          >
            <MoreIcon />
          </Button>
        )}
        <PaneToggle />
      </div>
    </header>
  );
}
