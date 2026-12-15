import { MENU_ITEM } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function RecipientOption({
  active,
  className = MENU_ITEM,
  ...props
}: Omit<ComponentProps<"button">, "aria-selected" | "role" | "type"> & {
  readonly active: boolean;
}) {
  return (
    <button
      aria-selected={active}
      className={cn(className, active && "bg-menu-selected")}
      role="option"
      type="button"
      {...props}
    />
  );
}
