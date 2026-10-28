import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import type { ReactNode } from "react";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { TitlebarNav } from "@/components/shell/titlebar-nav";
import { UpdateButton } from "@/components/shell/update-button";
import { TabStrip } from "@/components/tabs/tab-strip";
import type { Section } from "@/tabs/tab-model";
import type { TabActions } from "@/tabs/use-tab-actions";

export function TabBar({
  actions,
  activeId,
  end,
  extra,
  home,
  more,
  newTab,
  pane,
  section,
}: {
  readonly actions: TabActions;
  readonly activeId: string | null;
  readonly end?: ReactNode;
  readonly extra?: ReactNode;
  readonly home: ReactNode;
  readonly more?: ReactNode;
  readonly newTab: ReactNode;
  readonly pane: ReactNode;
  readonly section?: Section | null;
}) {
  const { open, isMobile } = useSidebar();
  const sidebarShown = open && !isMobile;
  return (
    <header
      className="@container/titlebar titlebar titlebar-strip flex h-10 shrink-0 items-center gap-1.5 px-2 desktop:pl-0"
      data-design="tab-bar"
      data-tab-strip=""
    >
      <TitlebarNav />
      {sidebarShown ? null : <SidebarToggle />}
      {home}
      <TabStrip
        actions={actions}
        activeId={activeId}
        extra={extra}
        newTab={newTab}
        section={section}
      />
      <div className="flex flex-1 items-center justify-end gap-1.5 whitespace-nowrap *:shrink-0">
        <UpdateButton />
        {end}
        {more}
        {pane}
      </div>
    </header>
  );
}
