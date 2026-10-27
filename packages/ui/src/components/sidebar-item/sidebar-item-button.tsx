import { SidebarMenuButton } from "@avazal/ui/components/ui/sidebar-menu";
import { SIDEBAR_ITEM } from "@avazal/ui/lib/list-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SidebarItemButton({
  active = false,
  className,
  ...props
}: Omit<
  ComponentProps<typeof SidebarMenuButton>,
  "isActive" | "size" | "variant"
> & {
  readonly active?: boolean;
}) {
  return (
    <SidebarMenuButton
      className={cn(SIDEBAR_ITEM, className)}
      isActive={active}
      {...props}
    />
  );
}
