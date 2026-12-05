import { DropdownMenuContent } from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function MenuPopup({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuContent>) {
  return (
    <DropdownMenuContent
      align="end"
      className={cn(
        "min-w-36 rounded-[10px] font-display shadow-[inset_0_0_0_0.5px_var(--color-edge),0_8px_24px_#00000080]",
        className
      )}
      {...props}
    />
  );
}
