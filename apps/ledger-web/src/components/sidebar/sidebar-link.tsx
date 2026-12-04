import { cn } from "@avazal/ui/lib/utils";
import { createLink } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import type { Glyph } from "@/components/icon/glyph";
import { Icon } from "@/components/icon/icon";
import {
  SIDEBAR_ITEM,
  SIDEBAR_ITEM_ICON,
} from "@/components/sidebar/sidebar-item-styles";

function SidebarAnchor({
  glyph,
  className,
  children,
  ...props
}: ComponentProps<"a"> & { readonly glyph: Glyph }) {
  return (
    <a
      className={cn(
        SIDEBAR_ITEM,
        "hover:bg-alpha-4 focus-visible:bg-alpha-4 data-[status=active]:bg-selected data-[status=active]:text-ink",
        className
      )}
      {...props}
    >
      <Icon className={SIDEBAR_ITEM_ICON} glyph={glyph} />
      {children}
    </a>
  );
}

export const SidebarLink = createLink(SidebarAnchor);
