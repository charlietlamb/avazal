import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { MENU_ROW } from "@/ledger/components/menu/menu-row";

export function MenuItem({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuItem>) {
  return <DropdownMenuItem className={cn(MENU_ROW, className)} {...props} />;
}
