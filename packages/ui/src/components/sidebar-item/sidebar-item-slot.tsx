import {
  SIDEBAR_ITEM_SLOT,
  type SidebarItemSlotVariant,
} from "@avazal/ui/lib/styles/navigation/sidebar-item-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SidebarItemSlot({
  className,
  variant,
  ...props
}: ComponentProps<"span"> & { readonly variant: SidebarItemSlotVariant }) {
  return (
    <span
      className={cn(SIDEBAR_ITEM_SLOT[variant], className)}
      data-slot={variant === "count" ? "sidebar-slot" : `sidebar-${variant}`}
      {...props}
    />
  );
}
