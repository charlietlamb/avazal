import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { cn } from "@avazal/ui/lib/utils";
import type { Icon } from "@phosphor-icons/react";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { usePaneBar } from "@/panes/frame/pane-header";

/* In a split pane this bar is the pane's header: one title row, not two. */
export function HomeHeader({
  icon: Glyph,
  title,
  tabs,
  children,
}: {
  readonly icon: Icon | ReactElement;
  readonly title: string;
  readonly tabs?: ReactNode;
  readonly children?: ReactNode;
}) {
  const bar = usePaneBar();
  return (
    <>
      <HeaderBar
        className={cn("gap-2", tabs && "border-b-0", bar.className)}
        data-pane-drag={bar.id ?? undefined}
        size="pane"
      >
        {bar.lead}
        {isValidElement(Glyph) ? (
          Glyph
        ) : (
          <Glyph
            aria-hidden="true"
            className="size-4 shrink-0 text-icon"
            weight="bold"
          />
        )}
        <HeaderBar.Title className="mr-auto text-message" data-pane-title="">
          {title}
        </HeaderBar.Title>
        {children}
        {bar.trail}
      </HeaderBar>
      {tabs}
    </>
  );
}
