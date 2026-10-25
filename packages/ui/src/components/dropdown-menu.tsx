import {
  MENU_ITEM,
  MENU_SEPARATOR,
  POPUP,
  POPUP_MOTION,
} from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { CaretRightIcon, CheckIcon } from "@phosphor-icons/react";
import type * as React from "react";

const MENU_ITEM_CLASS = cn("group/dropdown-menu-item", MENU_ITEM);

type MenuPopupProps = MenuPrimitive.Popup.Props &
  Pick<
    MenuPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset"
  >;

function MenuPopup({
  align,
  alignOffset,
  side,
  sideOffset = 4,
  className,
  ...props
}: MenuPopupProps) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        className="isolate z-50 outline-none"
        side={side}
        sideOffset={sideOffset}
      >
        <MenuPrimitive.Popup
          className={cn(
            "no-scrollbar max-h-(--available-height) max-w-(--available-width) overflow-y-auto p-1",
            POPUP,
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

export function DropdownMenuSubTrigger({
  caretClassName,
  children,
  className,
  ...props
}: MenuPrimitive.SubmenuTrigger.Props & { readonly caretClassName?: string }) {
  return (
    <MenuPrimitive.SubmenuTrigger
      className={cn(
        MENU_ITEM_CLASS,
        "data-popup-open:bg-alpha-8 data-popup-open:text-foreground",
        className
      )}
      {...props}
    >
      {children}
      <CaretRightIcon
        aria-hidden="true"
        className={cn("ml-auto size-3.5", caretClassName)}
      />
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
        className="ml-auto text-foreground data-unchecked:invisible [[data-slot=dropdown-menu-shortcut]~&]:ml-2"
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
}: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "ml-auto text-3xs text-muted-foreground tracking-widest group-focus/dropdown-menu-item:text-accent-foreground",
        className
      )}
      data-slot="dropdown-menu-shortcut"
      {...props}
    />
  );
}
