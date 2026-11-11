import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { cn } from "@avazal/ui/lib/utils";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { CloseIcon } from "@/components/icons/app-icons";
import { BackGlyph, ForwardGlyph } from "@/components/tabs/tab-icons";
import { useTabView } from "@/components/tabs/tab-view";
import { PaneMenu } from "@/panes/frame/pane-menu";
import { MAIN_PANE } from "@/panes/pane-layout";
import { closePane, usePaneTabs } from "@/panes/pane-store";

/* Any header that is a pane's header is its drag handle (MP2·B). */
export const PANE_DRAG = "cursor-grab select-none active:cursor-grabbing";

export const dragHandleOf = (id: string | null) =>
  id === null || id === MAIN_PANE ? undefined : id;

/* The pane's own back and forward, on its private history. */
export function PaneNav() {
  const { history } = useRouter();
  useRouterState({ select: (state) => state.location.href });
  const index = history.location.state.__TSR_index ?? 0;
  return (
    <div className="flex shrink-0 items-center">
      <IconButton
        aria-label="Back"
        disabled={!history.canGoBack()}
        look="bare-xs"
        onClick={() => history.back()}
      >
        <BackGlyph />
      </IconButton>
      <IconButton
        aria-label="Forward"
        disabled={index >= history.length - 1}
        look="bare-xs"
        onClick={() => history.forward()}
      >
        <ForwardGlyph />
      </IconButton>
    </div>
  );
}

/* Paper MP6 menu and close, at the trailing end of whichever header the pane shows. */
export function PaneControls({ id }: { readonly id: string }) {
  const href = useRouterState({ select: (state) => state.location.href });
  return (
    <>
      <PaneMenu href={href} id={id} />
      <IconButton
        aria-label="Close pane"
        look="header"
        onClick={() => closePane(id)}
      >
        <CloseIcon />
      </IconButton>
    </>
  );
}

/* Paper MP1: 40px header for surfaces that don't draw their own. */
export function PaneHeader({ id }: { readonly id: string }) {
  const tab = usePaneTabs().get(id);
  const viewOf = useTabView();
  const view = tab === undefined ? null : viewOf(tab);
  return (
    <header
      className={cn(
        "flex h-10 shrink-0 items-center gap-1.5 border-border-subtle border-b pr-1.5 pl-2",
        dragHandleOf(id) && PANE_DRAG
      )}
      data-pane-drag={dragHandleOf(id)}
    >
      <PaneNav />
      <span className="flex size-4 shrink-0 items-center justify-center text-icon [&_svg]:size-3.5">
        {view?.mark}
      </span>
      <h2
        className="min-w-0 flex-1 truncate font-semibold text-ink text-label leading-5"
        data-pane-title=""
        dir="auto"
      >
        {view?.title ?? ""}
      </h2>
      <PaneControls id={id} />
    </header>
  );
}
