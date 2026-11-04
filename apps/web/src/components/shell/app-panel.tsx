import { SidePane } from "@avazal/ui/components/side-pane";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { cn } from "@avazal/ui/lib/utils";
import { useSearch } from "@tanstack/react-router";
import { lazy, type ReactNode, Suspense } from "react";
import { NewTabPage } from "@/components/new-tab/new-tab-page";
import {
  PANEL_ALONE,
  PANEL_JOINED,
  PANEL_SURFACE,
} from "@/components/shell/app-sidebar-style";
import { useShownBlankTab } from "@/tabs/tab-store";

const ObjectPane = lazy(() =>
  import("@/objects/object-pane").then((module) => ({
    default: module.ObjectPane,
  }))
);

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
  return (
    <div className="flex min-w-0 flex-1 flex-col desktop:pt-(--titlebar-height) pt-2 pr-2 pb-2 max-md:pl-2 md:peer-data-[state=collapsed]:pl-2">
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
            pane={
              pane ? (
                <Suspense fallback={null}>
                  <ObjectPane id={pane} key={pane} />
                </Suspense>
              ) : null
            }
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
