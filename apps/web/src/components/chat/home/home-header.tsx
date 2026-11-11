import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { cn } from "@avazal/ui/lib/utils";
import type { Icon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import {
  dragHandleOf,
  PANE_DRAG,
  PaneControls,
  PaneNav,
} from "@/panes/frame/pane-header";
import { usePaneHeaderClaim } from "@/panes/pane-context";

/* In a split pane this bar is the pane's header: one title row, not two. */
export function HomeHeader({
  icon: Icon,
  title,
  tabs,
  children,
}: {
  readonly icon: Icon;
  readonly title: string;
  readonly tabs?: ReactNode;
  readonly children?: ReactNode;
}) {
  const pane = usePaneHeaderClaim();
  return (
    <>
      <HeaderBar
        className={cn(
          "gap-2",
          tabs && "border-b-0",
          pane !== null &&
            cn(dragHandleOf(pane) && PANE_DRAG, "gap-1.5 pr-1.5 pl-2")
        )}
        data-pane-drag={dragHandleOf(pane)}
        size="pane"
      >
        {pane === null ? null : <PaneNav />}
        <Icon
          aria-hidden="true"
          className="size-4.5 shrink-0 text-icon"
          weight="bold"
        />
        <HeaderBar.Title className="text-title" data-pane-title="">
          {title}
        </HeaderBar.Title>
        {children}
        {pane === null ? null : <PaneControls id={pane} />}
      </HeaderBar>
      {tabs}
    </>
  );
}
