import { DropdownMenuContent } from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { MENU_PANEL } from "@/ledger/components/menu/menu-row";

export function MenuPopup({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuContent>) {
  return (
    <DropdownMenuContent
      align="end"
      className={cn("min-w-36", MENU_PANEL, className)}
      {...props}
    />
  );
}
