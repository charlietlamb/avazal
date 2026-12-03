import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { ResizablePanel } from "@avazal/ui/components/ui/resizable";
import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { toastHostRef } from "@avazal/ui/lib/notifications/toast-host";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { cn } from "@avazal/ui/lib/utils";
import { useSearch } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { NewTabPage } from "@/components/new-tab/new-tab-page";
import { PANEL_SURFACE } from "@/components/shell/app-sidebar-style";
import { UnclaimedPaneHeader } from "@/panes/frame/pane-header";
import { PaneGrid } from "@/panes/grid/pane-grid";
import { ObjectPane } from "@/panes/lazy-panes";
import { PaneHeaderContext, usePaneHeaderSlot } from "@/panes/pane-context";
import { MAIN_PANE } from "@/panes/pane-layout";
import { usePaneSplit } from "@/panes/pane-store";
import { useTabBarHidden } from "@/tabs/bar/use-tab-bar-hidden";
import { useShownBlankTab } from "@/tabs/store/tab-store";

const MAIN_PANEL = "main";
const MAIN_MIN_WIDTH = 360;
const VISIBLE = { overflow: "visible" } as const;

export function AppPanel({
  bar,
  children,
  surfaceClassName,
}: {
  readonly bar: ReactNode;
  readonly children: ReactNode;
  readonly surfaceClassName?: string;
}) {
  const { inPane } = usePaneScope();
  const blank = useShownBlankTab();
  const { pane } = useSearch({ strict: false });
  const barHidden = useTabBarHidden();
  const { open, isMobile } = useSidebar();
  const split = usePaneSplit();
  const header = usePaneHeaderSlot(MAIN_PANE);
  const [claimToasts] = useState(toastHostRef);
  const content = (
    <SidePane.Layout pane={pane ? <ObjectPane id={pane} key={pane} /> : null}>
      {children}
    </SidePane.Layout>
  );
  /* Inside a split pane the card, header and tab bar belong to the grid. */
  if (inPane) {
    return <div className="flex min-h-0 min-w-0 flex-1">{content}</div>;
  }
  return (
    <ResizablePanel
      className={cn(
        "flex min-w-0 flex-col pr-2 pb-2",
        barHidden ? "pt-2" : "desktop:pt-(--titlebar-height)"
      )}
      id={MAIN_PANEL}
      minSize={MAIN_MIN_WIDTH}
      style={VISIBLE}
    >
      {bar}
      <PaneGrid
        className={open && !isMobile ? undefined : "pl-1.75"}
        main={
          <main
            className={cn(
              PANEL_SURFACE,
              "min-w-0 flex-col has-[.shadow-composer]:[--toast-lift:6rem]",
              blank === null && !split && surfaceClassName
            )}
            data-card-surface=""
            ref={claimToasts}
          >
            <PaneHeaderContext value={split ? header : null}>
              {split && blank === null ? (
                <UnclaimedPaneHeader slot={header} />
              ) : null}
              <div
                className={cn(
                  "flex min-h-0 flex-1",
                  blank !== null && "hidden"
                )}
              >
                {content}
              </div>
            </PaneHeaderContext>
            {blank === null ? null : <NewTabPage key={blank} tab={blank} />}
          </main>
        }
      />
    </ResizablePanel>
  );
}
