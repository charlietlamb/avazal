import type { ReactNode } from "react";
import { SiteHeader } from "@/components/landing/site-header";
import { WindowDragRegion } from "@/components/landing/window-drag-region";

export function PublicSiteFrame({
  as: Root,
  backdrop,
  headerActions,
  children,
}: {
  readonly as: "div" | "main";
  readonly backdrop: ReactNode;
  readonly headerActions?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <Root
      className="relative isolate flex min-h-svh flex-col bg-panel text-foreground"
      data-landing
    >
      {backdrop}
      <WindowDragRegion />
      <SiteHeader>{headerActions}</SiteHeader>
      {children}
    </Root>
  );
}
