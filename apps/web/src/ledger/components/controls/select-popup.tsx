import { SelectContent } from "@avazal/ui/components/ui/select/select-content";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SelectPopup({
  className,
  ...props
}: ComponentProps<typeof SelectContent>) {
  return (
    <SelectContent
      className={cn(
        "w-auto min-w-(--anchor-width) rounded-[10px] font-display shadow-[inset_0_0_0_0.5px_var(--color-edge),0_8px_24px_#00000080]",
        className
      )}
      {...props}
    />
  );
}
