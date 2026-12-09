import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { cn } from "@avazal/ui/lib/utils";
import { useLocation } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { Icon } from "@/ledger/components/icon/icon";
import { PanelCrumb } from "@/ledger/components/panel/panel-crumb";
import { PanelTitle } from "@/ledger/components/panel/panel-title";
import { routeHeader } from "@/ledger/components/panel/route-header";
import { SidebarToggle } from "@/ledger/components/shell/sidebar-toggle";

export function PanelHeader({
  className,
  children,
  detail,
  title,
  ...props
}: ComponentProps<"header"> & {
  readonly detail?: string;
  readonly title?: string;
}) {
  const { open, isMobile } = useSidebar();
  const pathname = useLocation({ select: (location) => location.pathname });
  const route = routeHeader(pathname);
  const shown = title ?? route.title;
  const docked = open && !isMobile;
  return (
    <header
      className={cn(
        "flex h-13 shrink-0 items-center gap-1 pr-4 pl-(--panel-inset) shadow-[inset_0_-0.5px_0_var(--color-border-subtle)]",
        className
      )}
      {...props}
    >
      {docked ? null : <SidebarToggle className="max-md:-ml-1.75 md:-ml-8" />}
      <div
        className="flex min-w-0 grow items-center gap-2"
        data-layout-rider=""
      >
        <Icon className="text-icon" glyph={route.glyph} size={14} />
        {route.parent ? (
          <PanelCrumb to={route.parent.to}>{route.parent.label}</PanelCrumb>
        ) : null}
        <SkeletonScope loading={shown === undefined}>
          <PanelTitle>{shown ?? "Loading"}</PanelTitle>
        </SkeletonScope>
        {detail ? (
          <span className="min-w-0 truncate text-ink-muted text-sm/5 starting:opacity-0 transition-opacity">
            {detail}
          </span>
        ) : null}
        {children}
      </div>
    </header>
  );
}
