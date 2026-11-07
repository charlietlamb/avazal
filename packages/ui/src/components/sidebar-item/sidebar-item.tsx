import { SidebarItemButton } from "@avazal/ui/components/sidebar-item/sidebar-item-button";
import { SidebarItemIcon } from "@avazal/ui/components/sidebar-item/sidebar-item-icon";
import { SidebarItemLabel } from "@avazal/ui/components/sidebar-item/sidebar-item-label";
import { SidebarItemRoot } from "@avazal/ui/components/sidebar-item/sidebar-item-root";
import { SidebarItemSlot } from "@avazal/ui/components/sidebar-item/sidebar-item-slot";
import { SidebarItemSelection } from "@avazal/ui/lib/state/sidebar-item-selection";

export const SidebarItem = Object.assign(SidebarItemRoot, {
  Button: SidebarItemButton,
  Icon: SidebarItemIcon,
  Label: SidebarItemLabel,
  Selection: SidebarItemSelection,
  Slot: SidebarItemSlot,
});
