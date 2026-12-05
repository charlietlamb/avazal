import { SelectContent } from "@avazal/ui/components/ui/select/select-content";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { MENU_PANEL } from "@/ledger/components/menu/menu-row";

export function SelectPopup({
  className,
  ...props
}: ComponentProps<typeof SelectContent>) {
  return (
    <SelectContent
      className={cn("w-auto min-w-(--anchor-width)", MENU_PANEL, className)}
      {...props}
    />
  );
}
