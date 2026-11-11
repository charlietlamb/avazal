import { PaneScopeContext } from "@avazal/ui/lib/state/pane-scope";
import { cn } from "@avazal/ui/lib/utils";
import { Matches, RouterContextProvider } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import {
  PANEL_ALONE,
  PANEL_SURFACE,
} from "@/components/shell/app-sidebar-style";
import { PaneHeader } from "@/panes/frame/pane-header";
import { PaneIdContext } from "@/panes/pane-context";
import { paneRouterFor } from "@/panes/pane-routers";
import { paneScope } from "@/panes/pane-scopes";
import { isThreadHref, setPaneHref, useFocusedPane } from "@/panes/pane-store";

/* One card: the pane header over the app's own routes on the pane's private history. */
export function PaneSurface({
  href,
  id,
}: {
  readonly href: string;
  readonly id: string;
}) {
  const router = paneRouterFor(id, href);
  const scope = useMemo(() => paneScope(id), [id]);
  const focused = useFocusedPane() === id;
  useEffect(
    () =>
      router.subscribe("onResolved", () =>
        setPaneHref(id, router.state.location.href)
      ),
    [router, id]
  );
  return (
    <section
      aria-label="Split pane"
      className={cn(
        PANEL_SURFACE,
        PANEL_ALONE,
        "min-w-0 flex-col transition-[border-color] duration-150",
        focused && "border-line-strong"
      )}
      data-pane-surface={id}
    >
      <PaneScopeContext value={scope}>
        <PaneIdContext value={id}>
          <RouterContextProvider router={router}>
            {/* A thread pane's own header moves and closes it (Paper MP8). */}
            {isThreadHref(href) ? null : <PaneHeader id={id} />}
            <div className="flex min-h-0 min-w-0 flex-1">
              <Matches />
            </div>
          </RouterContextProvider>
        </PaneIdContext>
      </PaneScopeContext>
    </section>
  );
}
