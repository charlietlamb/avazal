import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import type { ReactNode } from "react";
import { useChatPreferences } from "@/chat/use-chat-preferences";
import { ChangeRequestMenu } from "@/components/change-requests/change-request-menu";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { TitlebarNav } from "@/components/shell/titlebar-nav";
import { UpdateButton } from "@/components/shell/update-button";
import { TabStrip } from "@/components/tabs/tab-strip";
import type { Section } from "@/tabs/tab-schema";
import { useActiveTab } from "@/tabs/use-active-tab";
import type { TabActions } from "@/tabs/use-tab-actions";

function HiddenTabStrip({
  activeId,
  extra,
  section,
}: {
  readonly activeId: string | null;
  readonly extra: ReactNode;
  readonly section: Section | null;
}) {
  useActiveTab(section, activeId);
  return extra === null ? null : (
    <ul className="flex min-w-0 items-center gap-1.5">{extra}</ul>
  );
}

export function TabBar({
  actions,
  activeId,
  end,
  extra = null,
  more,
  pane,
  section = null,
}: {
  readonly actions: TabActions;
  readonly activeId: string | null;
  readonly end?: ReactNode;
  readonly extra?: ReactNode;
  readonly more?: ReactNode;
  readonly pane: ReactNode;
  readonly section?: Section | null;
}) {
  const { open, isMobile } = useSidebar();
  const sidebarShown = open && !isMobile;
  const { showTabs } = useChatPreferences().preferences;
  return (
    <header
      className="@container/titlebar titlebar titlebar-strip flex h-10 shrink-0 items-center gap-1.5 px-2 desktop:pl-0"
      data-design="tab-bar"
      data-tab-strip=""
    >
      <TitlebarNav />
      {sidebarShown ? null : <SidebarToggle />}
      {showTabs ? (
        <TabStrip
          actions={actions}
          activeId={activeId}
          extra={extra}
          section={section}
        />
      ) : (
        <HiddenTabStrip activeId={activeId} extra={extra} section={section} />
      )}
      <div className="flex flex-1 items-center justify-end gap-1.5 whitespace-nowrap *:shrink-0">
        {end}
        <ChangeRequestMenu />
        {more}
        {pane}
        <UpdateButton />
      </div>
    </header>
  );
}
