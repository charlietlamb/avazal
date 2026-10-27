import { SidebarMenuItem } from "@avazal/ui/components/ui/sidebar-menu";
import type { ComponentProps } from "react";

export function SidebarItemRoot(props: ComponentProps<"li">) {
  return <SidebarMenuItem {...props} />;
}
