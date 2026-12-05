import {
  DropdownMenu,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import type { ComponentProps } from "react";
import { MenuItem } from "@/ledger/components/menu/menu-item";
import { MenuPopup } from "@/ledger/components/menu/menu-popup";

function MenuRoot(props: ComponentProps<typeof DropdownMenu>) {
  return <DropdownMenu {...props} />;
}

export const Menu = Object.assign(MenuRoot, {
  Item: MenuItem,
  Popup: MenuPopup,
  Trigger: DropdownMenuTrigger,
});
