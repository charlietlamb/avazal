import {
  DropdownMenu,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MenuItem } from "@/components/menu/menu-item";
import { MenuPopup } from "@/components/menu/menu-popup";

export const Menu = Object.assign(DropdownMenu, {
  Item: MenuItem,
  Popup: MenuPopup,
  Trigger: DropdownMenuTrigger,
});
