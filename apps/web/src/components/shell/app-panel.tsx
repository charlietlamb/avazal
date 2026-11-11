import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { cn } from "@avazal/ui/lib/utils";
import { useSearch } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { NewTabPage } from "@/components/new-tab/new-tab-page";
import {
  PANEL_ALONE,
  PANEL_FOCUSED,
  PANEL_JOINED,
  PANEL_SURFACE,
} from "@/components/shell/app-sidebar-style";
import { ObjectPane } from "@/objects/object-pane";
import { PaneGrid } from "@/panes/grid/pane-grid";
import { MAIN_PANE } from "@/panes/pane-layout";
import { useFocusedPane, usePaneLayout } from "@/panes/pane-store";
import { useTabBarHidden } from "@/tabs/bar/use-tab-bar-hidden";
import { useShownBlankTab } from "@/tabs/store/tab-store";

export function AppPanel({
  bar,
  children,
  overlay,
}: {
  readonly bar: ReactNode;
  readonly children: ReactNode;
  readonly overlay?: ReactNode;
}) {
  const { open, isMobile } = useSidebar();
  const { inPane } = usePaneScope();
  const blank = useShownBlankTab();
  const { pane } = useSearch({ strict: false });
  const barHidden = useTabBarHidden();
  const split = usePaneLayout().columns.length > 0;
  const focused = useFocusedPane() === MAIN_PANE;
  const content = (
    <SidePane.Layout pane={pane ? <ObjectPane id={pane} key={pane} /> : null}>
      {children}
    </SidePane.Layout>
  );
  /* Inside a split pane the card, header and tab bar belong to the grid. */
  if (inPane) {
    return <div className="flex min-h-0 min-w-0 flex-1">{content}</div>;
  }
  const joined = open && !isMobile && !split;
  return (
    <div
      className={cn(
        "flex min-w-0 flex-1 flex-col pt-2 pr-2 pb-2 max-md:pl-2 md:peer-data-[state=collapsed]:pl-2",
        !barHidden && "desktop:pt-(--titlebar-height)"
      )}
    >
      {bar}
      <PaneGrid
        main={
          <main
            className={cn(
              PANEL_SURFACE,
              "min-w-0 flex-col transition-[border-color] duration-150",
              joined ? PANEL_JOINED : PANEL_ALONE,
              split && focused && PANEL_FOCUSED
            )}
          >
            <div
              className={cn("flex min-h-0 flex-1", blank !== null && "hidden")}
            >
              {content}
            </div>
            {blank === null ? null : <NewTabPage key={blank} />}
            {overlay}
          </main>
        }
      />
    </div>
  );
}
