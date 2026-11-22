import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { cn } from "@avazal/ui/lib/utils";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { type ReactNode, use } from "react";
import { CloseIcon } from "@/components/icons/app-icons";
import { BackGlyph, ForwardGlyph } from "@/components/tabs/tab-icons";
import { useTabView } from "@/components/tabs/tab-view";
import { PaneMenu } from "@/panes/frame/pane-menu";
import { PaneSwitcher } from "@/panes/frame/pane-switcher";
import {
  PaneBarPartContext,
  type PaneHeaderSlot,
  useHeaderClaimed,
  usePaneHeaderClaim,
} from "@/panes/pane-context";
import { animateLayout } from "@/panes/pane-motion";
import { closePane, usePaneTabs } from "@/panes/pane-store";
import { useSoloPane } from "@/panes/use-solo-pane";

/* Paper MP1 + MP2·B: whichever header a card shows is its 44px pane bar and drag handle. */
const PANE_BAR =
  "mt-1 h-11 cursor-grab select-none gap-1.5 pr-2.5 pl-2 active:cursor-grabbing";

const PANE_BAR_COMPACT = cn(
  PANE_BAR,
  "mt-0 h-11 gap-1 border-b-0 pr-2 pl-2 shadow-[inset_0_-1px_0_var(--color-border)]"
);

const NAV_BUTTON = "h-7 w-6";

/* The pane's own back and forward, on its private history. */
function PaneNav() {
  const { history } = useRouter();
  useRouterState({ select: (state) => state.location.href });
  const index = history.location.state.__TSR_index ?? 0;
  return (
    <div className="mr-1 flex shrink-0 items-center">
      <IconButton
        aria-label="Back"
        className={NAV_BUTTON}
        disabled={!history.canGoBack()}
        look="bare-xs"
        onClick={() => history.back()}
      >
        <BackGlyph />
      </IconButton>
      <IconButton
        aria-label="Forward"
        className={NAV_BUTTON}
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
function PaneControls({ id }: { readonly id: string }) {
  const href = useRouterState({ select: (state) => state.location.href });
  const solo = useSoloPane();
  return (
    <span className="layout-end flex shrink-0 items-center">
      {solo?.shown === id ? <PaneSwitcher solo={solo} /> : null}
      <PaneMenu href={href} id={id} />
      <IconButton
        aria-label="Close pane"
        look="header"
        onClick={() => animateLayout(() => closePane(id))}
      >
        <CloseIcon />
      </IconButton>
    </span>
  );
}

interface PaneBar {
  readonly className?: string;
  readonly id: string | null;
  readonly lead: ReactNode;
  readonly trail: ReactNode;
}

const NO_BAR: PaneBar = { id: null, lead: null, trail: null };

export function usePaneBar({
  compact = false,
  enabled = true,
}: {
  readonly compact?: boolean;
  readonly enabled?: boolean;
} = {}): PaneBar {
  const id = usePaneHeaderClaim(enabled);
  const part = use(PaneBarPartContext);
  if (id === null) {
    return NO_BAR;
  }
  return {
    id,
    className: compact ? PANE_BAR_COMPACT : PANE_BAR,
    lead:
      part === "aside" ? (
        <span className="hidden max-lg:contents">
          <PaneNav />
        </span>
      ) : (
        <PaneNav />
      ),
    trail: part === "lead" ? null : <PaneControls id={id} />,
  };
}

/* Paper MP1: 40px header for surfaces that don't draw their own. */
export function UnclaimedPaneHeader({
  slot,
}: {
  readonly slot: PaneHeaderSlot;
}) {
  return useHeaderClaimed(slot) ? null : <PaneHeader id={slot.id} />;
}

export function PaneHeader({ id }: { readonly id: string }) {
  const tab = usePaneTabs().get(id);
  const viewOf = useTabView();
  const view = tab === undefined ? null : viewOf(tab);
  return (
    <header
      className={cn("flex shrink-0 items-center", PANE_BAR)}
      data-pane-drag={id}
    >
      <PaneNav />
      <span className="flex size-4 shrink-0 items-center justify-center text-icon [&_svg]:size-3.5">
        {view?.mark}
      </span>
      <h2
        className="min-w-0 flex-1 truncate font-medium text-ink text-title tracking-[-0.01em]"
        data-pane-title=""
        dir="auto"
      >
        {view?.title ?? ""}
      </h2>
      <PaneControls id={id} />
    </header>
  );
}
