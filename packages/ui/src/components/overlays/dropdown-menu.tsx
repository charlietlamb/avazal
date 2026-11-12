import { Kbd } from "@avazal/ui/components/kbd";
import {
  MENU_CARET,
  MENU_ITEM,
  MENU_LABEL,
  MENU_SEPARATOR,
  MENU_SURFACE,
  POPUP_MOTION,
} from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { CaretRightIcon, CheckIcon } from "@phosphor-icons/react";
import type { ComponentProps } from "react";

const MENU_ITEM_CLASS = cn("group/dropdown-menu-item", MENU_ITEM);

type MenuPopupProps = MenuPrimitive.Popup.Props &
  Pick<
    MenuPrimitive.Positioner.Props,
    "align" | "alignOffset" | "anchor" | "side" | "sideOffset"
  > &
  Pick<MenuPrimitive.Portal.Props, "container">;

function MenuPopup({
  align,
  anchor,
  alignOffset,
  container,
  side,
  sideOffset = 4,
  className,
  ...props
}: MenuPopupProps) {
  return (
    <MenuPrimitive.Portal container={container}>
      <MenuPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        className="isolate z-50 outline-none"
        side={side}
        sideOffset={sideOffset}
      >
        <MenuPrimitive.Popup
          className={cn(
            "no-scrollbar max-h-(--available-height) max-w-(--available-width) overflow-y-auto",
            MENU_SURFACE,
            POPUP_MOTION,
            className
          )}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

export const DropdownMenu = MenuPrimitive.Root;

export const DropdownMenuTrigger = MenuPrimitive.Trigger;

export const DropdownMenuSub = MenuPrimitive.SubmenuRoot;

export const DropdownMenuGroup = MenuPrimitive.Group;

export function DropdownMenuLabel({
  className,
  ...props
}: MenuPrimitive.GroupLabel.Props) {
  return (
    <MenuPrimitive.GroupLabel
      className={cn(MENU_LABEL, className)}
      {...props}
    />
  );
}

export function DropdownMenuSubTrigger({
  caret = true,
  children,
  className,
  ...props
}: MenuPrimitive.SubmenuTrigger.Props & { readonly caret?: boolean }) {
  return (
    <MenuPrimitive.SubmenuTrigger
      className={cn(MENU_ITEM_CLASS, className)}
      {...props}
    >
      {children}
      {caret ? (
        <CaretRightIcon aria-hidden="true" className={MENU_CARET} />
      ) : null}
    </MenuPrimitive.SubmenuTrigger>
  );
}

export function DropdownMenuSubContent({
  className,
  ...props
}: MenuPopupProps) {
  return (
    <MenuPopup
      align="start"
      className={cn("min-w-48", className)}
      side="right"
      {...props}
    />
  );
}

export function DropdownMenuContent({ className, ...props }: MenuPopupProps) {
  return (
    <MenuPopup
      align="start"
      className={cn("min-w-(--anchor-width)", className)}
      side="bottom"
      {...props}
    />
  );
}

export function DropdownMenuItem({
  className,
  ...props
}: MenuPrimitive.Item.Props) {
  return (
    <MenuPrimitive.Item className={cn(MENU_ITEM_CLASS, className)} {...props} />
  );
}

export function DropdownMenuCheckboxItem({
  children,
  className,
  ...props
}: MenuPrimitive.CheckboxItem.Props) {
  return (
    <MenuPrimitive.CheckboxItem
      className={cn(MENU_ITEM_CLASS, className)}
      {...props}
    >
      {children}
      <MenuPrimitive.CheckboxItemIndicator
        className="ml-auto text-icon data-unchecked:invisible [&_svg]:size-3"
        keepMounted
      >
        <CheckIcon aria-hidden="true" weight="bold" />
      </MenuPrimitive.CheckboxItemIndicator>
    </MenuPrimitive.CheckboxItem>
  );
}

export function DropdownMenuSeparator({
  className,
  ...props
}: MenuPrimitive.Separator.Props) {
  return (
    <MenuPrimitive.Separator
      className={cn(MENU_SEPARATOR, className)}
      {...props}
    />
  );
}

export function DropdownMenuShortcut({
  className,
  ...props
}: ComponentProps<typeof Kbd>) {
  return (
    <Kbd
      className={cn("ml-auto bg-chip text-ink-subtle shadow-none", className)}
      {...props}
    />
  );
}
