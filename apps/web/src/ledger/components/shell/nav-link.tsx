import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { cn } from "@avazal/ui/lib/utils";
import { createLink } from "@tanstack/react-router";
import type { ComponentProps, ReactNode } from "react";
import type { Glyph } from "@/ledger/components/icon/glyph";
import { Icon } from "@/ledger/components/icon/icon";
import { NAV_ROW } from "@/ledger/components/shell/nav-row";
import { boardAvailable } from "@/ledger/lib/pending-boards";

function NavAnchor({
  children,
  className,
  glyph,
  trailing,
  ...props
}: ComponentProps<"a"> & {
  readonly glyph: Glyph;
  readonly trailing?: ReactNode;
}) {
  const { setOpenMobile } = useSidebar();
  if (!boardAvailable(props.href ?? "")) {
    return null;
  }
  return (
    <SidebarItem>
      <SidebarItem.Button
        active={props["aria-current"] === "page"}
        className={cn(NAV_ROW, className)}
        onClick={() => setOpenMobile(false)}
        render={<a {...props} />}
      >
        <SidebarItem.Icon>
          <Icon glyph={glyph} />
        </SidebarItem.Icon>
        <SidebarItem.Label>{children}</SidebarItem.Label>
        {trailing}
      </SidebarItem.Button>
    </SidebarItem>
  );
}

export const NavLink = createLink(NavAnchor);
