import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { cn } from "@avazal/ui/lib/utils";
import type { Icon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { PANE_BAR, PaneControls, PaneNav } from "@/panes/frame/pane-header";
import { usePaneHeaderClaim } from "@/panes/pane-context";

/* In a split pane this bar is the pane's header: one title row, not two. */
export function HomeHeader({
  icon: Icon,
  title,
  note,
  tabs,
  children,
}: {
  readonly icon: Icon;
  readonly title: string;
  readonly note?: ReactNode;
  readonly tabs?: ReactNode;
  readonly children?: ReactNode;
}) {
  const pane = usePaneHeaderClaim();
  return (
    <>
      <HeaderBar
        className={cn(
          "gap-1.5",
          tabs && "border-b-0",
          pane !== null && PANE_BAR
        )}
        data-pane-drag={pane ?? undefined}
        size="pane"
      >
        {pane === null ? null : <PaneNav />}
        <Icon
          aria-hidden="true"
          className="size-3.5 shrink-0 text-ink-secondary"
          weight="regular"
        />
        <HeaderBar.Title data-pane-title="">{title}</HeaderBar.Title>
        <span className="min-w-0 flex-1 truncate pl-0.5 text-ink-muted text-label tabular-nums leading-5">
          {note}
        </span>
        {children}
        {pane === null ? null : <PaneControls id={pane} />}
      </HeaderBar>
      {tabs}
    </>
  );
}
