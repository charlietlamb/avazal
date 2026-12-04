import { Menu as BaseMenu } from "@base-ui/react/menu";
import { MenuItem } from "@/components/menu/menu-item";
import { MenuPopup } from "@/components/menu/menu-popup";

export const Menu = Object.assign(BaseMenu.Root, {
  Item: MenuItem,
  Popup: MenuPopup,
  Trigger: BaseMenu.Trigger,
});
