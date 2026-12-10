import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import type { ReactNode } from "react";
import { ChangeRequestMenu } from "@/components/change-requests/change-request-menu";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { TitlebarNav } from "@/components/shell/titlebar-nav";
import { UpdateButton } from "@/components/shell/update-button";
import { TabStrip } from "@/components/tabs/strip/tab-strip";
import { useShowTabs } from "@/tabs/bar/use-show-tabs";
import { useTabBarHidden } from "@/tabs/bar/use-tab-bar-hidden";
import { useActiveTab } from "@/tabs/navigation/use-active-tab";
import type { TabActions } from "@/tabs/navigation/use-tab-actions";
import type { Section } from "@/tabs/store/tab-schema";

function UntabbedStrip({
  activeId,
  section,
}: {
  readonly activeId: string | null;
  readonly section: Section | null;
}) {
  useActiveTab(section, activeId);
  return null;
}

function HiddenTabBar({
  activeId,
  section,
}: {
  readonly activeId: string | null;
  readonly section: Section | null;
}) {
  useActiveTab(section, activeId);
  return (
    <header
      className="titlebar titlebar-strip desktop:flex hidden w-fit items-center"
      data-design="tab-bar"
    >
      <TitlebarNav />
    </header>
  );
}

export function TabBar({
  actions,
  activeId,
  end,
  extra = null,
  pane,
  section = null,
}: {
  readonly actions: TabActions;
  readonly activeId: string | null;
  readonly end?: ReactNode;
  readonly extra?: ReactNode;
  readonly pane: ReactNode;
  readonly section?: Section | null;
}) {
  const { open, isMobile } = useSidebar();
  const sidebarShown = open && !isMobile;
  const showTabs = useShowTabs();
  const hidden = useTabBarHidden();
  if (hidden) {
    return <HiddenTabBar activeId={activeId} section={section} />;
  }
  return (
    <header
      className="@container/titlebar titlebar titlebar-strip flex h-10 shrink-0 items-center gap-1 desktop:pr-1"
      data-design="tab-bar"
      data-tab-strip=""
    >
      <TitlebarNav />
      {sidebarShown ? null : <SidebarToggle reveal />}
      {showTabs ? (
        <TabStrip
          actions={actions}
          activeId={activeId}
          extra={extra}
          section={section}
        />
      ) : (
        <UntabbedStrip activeId={activeId} section={section} />
      )}
      <div className="layout-end ml-auto flex shrink-0 items-center justify-end gap-1.5 whitespace-nowrap *:shrink-0">
        {end}
        <ChangeRequestMenu />
        {pane}
        <UpdateButton />
      </div>
    </header>
  );
}
