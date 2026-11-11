import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { CloseIcon } from "@/components/icons/app-icons";
import {
  BackGlyph,
  ForwardGlyph,
  PaneGlyph,
} from "@/components/tabs/tab-icons";
import { useTabView } from "@/components/tabs/tab-view";
import { PaneMenu } from "@/panes/frame/pane-menu";
import { usePaneRoom } from "@/panes/pane-room";
import {
  closePane,
  openPane,
  usePaneLayout,
  usePaneTabs,
} from "@/panes/pane-store";

/* Paper MP1: 40px header; dragging it moves the pane (MP2·B). */
export function PaneHeader({ id }: { readonly id: string }) {
  const router = useRouter();
  const href = useRouterState({ select: (state) => state.location.href });
  const { history } = router;
  const index = history.location.state.__TSR_index ?? 0;
  const tab = usePaneTabs().get(id);
  const viewOf = useTabView();
  const view = tab === undefined ? null : viewOf(tab);
  const full = usePaneRoom(usePaneLayout()) !== "open";
  return (
    <header
      className="flex h-10 shrink-0 cursor-grab select-none items-center gap-1.5 border-border border-b pr-1.5 pl-2 active:cursor-grabbing"
      data-pane-drag={id}
    >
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
      <IconButton
        aria-label="Open in a new pane"
        disabled={full}
        look="header"
        onClick={() => openPane(href)}
      >
        <PaneGlyph />
      </IconButton>
      <PaneMenu href={href} id={id} />
      <IconButton
        aria-label="Close pane"
        look="header"
        onClick={() => closePane(id)}
      >
        <CloseIcon />
      </IconButton>
    </header>
  );
}
