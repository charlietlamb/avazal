import { Button } from "@avazal/ui/components/button";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { MoreIcon } from "@/components/mail/nav-icons";
import { PaneToggle } from "@/components/shell/pane-toggle";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import {
  NewEmailTabButton,
  type OpenSend,
  ThreadTabs,
} from "@/components/shell/thread-tabs";
import { TitlebarNav } from "@/components/shell/titlebar-nav";
import { UpdateButton } from "@/components/shell/update-button";
import type { Section } from "@/mail/thread-tabs";
import { useRunCommand } from "@/mail/use-run-command";

export function AppTabBar({
  activeId,
  composing = false,
  end,
  home,
  more,
  section = null,
  send = null,
}: {
  readonly activeId: string | null;
  readonly composing?: boolean;
  readonly end?: ReactNode;
  readonly home?: ReactNode;
  readonly more?: ReactNode;
  readonly section?: Section | null;
  readonly send?: OpenSend | null;
}) {
  const { open, isMobile } = useSidebar();
  const run = useRunCommand();
  const sidebarShown = open && !isMobile;
  return (
    <header
      className={cn(
        "titlebar titlebar-strip flex h-10 shrink-0 items-center gap-1.5 desktop:pr-2 pb-1"
      )}
      data-design="tab-bar"
      data-tab-strip=""
    >
      <TitlebarNav />
      {sidebarShown ? null : <SidebarToggle />}
      {home}
      <ThreadTabs
        activeId={activeId}
        composing={composing}
        newTab={<NewEmailTabButton />}
        section={section}
        send={send}
      />
      <div className="flex flex-1 items-center justify-end gap-0.5 whitespace-nowrap *:shrink-0">
        <UpdateButton />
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
