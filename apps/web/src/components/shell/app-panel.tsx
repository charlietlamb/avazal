import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { cn } from "@avazal/ui/lib/utils";
import { useSearch } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { NewTabPage } from "@/components/new-tab/new-tab-page";
import {
  PANEL_ALONE,
  PANEL_JOINED,
  PANEL_SURFACE,
} from "@/components/shell/app-sidebar-style";
import { ObjectPane } from "@/objects/object-pane";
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
  const joined = open && !isMobile;
  const blank = useShownBlankTab();
  const { pane } = useSearch({ strict: false });
  const barHidden = useTabBarHidden();
  return (
    <div
      className={cn(
        "flex min-w-0 flex-1 flex-col pt-2 pr-2 pb-2 max-md:pl-2 md:peer-data-[state=collapsed]:pl-2",
        !barHidden && "desktop:pt-(--titlebar-height)"
      )}
    >
      {bar}
      <main
        className={cn(
          PANEL_SURFACE,
          "flex-col",
          joined ? PANEL_JOINED : PANEL_ALONE
        )}
      >
        <div className={cn("flex min-h-0 flex-1", blank !== null && "hidden")}>
          <SidePane.Layout
            pane={pane ? <ObjectPane id={pane} key={pane} /> : null}
          >
            {children}
          </SidePane.Layout>
        </div>
        {blank === null ? null : <NewTabPage key={blank} />}
        {overlay}
      </main>
    </div>
  );
}
