import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { PaneGlyph } from "@/components/tabs/tab-icons";
import { SplitItems } from "@/panes/frame/split-items";
import { movePaneToTab } from "@/panes/open-in-new-tab";
import { MAIN_PANE } from "@/panes/pane-layout";
import { animateLayout } from "@/panes/pane-motion";
import { mainRouter } from "@/panes/pane-routers";
import {
  closeOtherPanes,
  closePane,
  evenOutPanes,
  keepPaneOpen,
  splitPane,
  toggleZoom,
  useContextualThreadPane,
  useZoomedPane,
} from "@/panes/pane-store";

/* Paper MP6: layout actions for one pane, behind the same pane glyph on every header. */
export function PaneMenu({
  href,
  id,
}: {
  readonly href: string;
  readonly id: string;
}) {
  const contextual = useContextualThreadPane(id);
  const zoomed = useZoomedPane() === id;
  const close = () => animateLayout(() => closePane(id));
  const openInMain = () => {
    mainRouter()
      ?.navigate({ href })
      .catch(() => undefined);
    close();
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<IconButton aria-label="Pane actions" look="header" />}
      >
        <PaneGlyph />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60" data-design="pane-menu">
        <SplitItems
          onSplit={(side) => animateLayout(() => splitPane(id, side))}
        />
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => toggleZoom(id)}>
          {zoomed ? "Restore layout" : "Zoom pane"}
          <DropdownMenuShortcut>⌘⇧↵</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => animateLayout(evenOutPanes)}>
          Even out sizes
        </DropdownMenuItem>
        {id === MAIN_PANE ? null : (
          <>
            {contextual ? (
              <DropdownMenuItem onClick={() => keepPaneOpen(id)}>
                Keep open
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onClick={openInMain}>
              Open in main view
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => animateLayout(() => movePaneToTab(id))}
            >
              Move to new tab
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={close}>Close pane</DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => animateLayout(() => closeOtherPanes(id))}
        >
          Close other panes
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
