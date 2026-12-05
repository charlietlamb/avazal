import { DialogContent } from "@avazal/ui/components/ui/dialog/dialog";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function DialogPopup({
  className,
  ...props
}: Omit<ComponentProps<typeof DialogContent>, "showCloseButton">) {
  return (
    <DialogContent
      className={cn(
        "flex w-140 max-w-[calc(100vw-2rem)] flex-col gap-4 rounded-[14px] border-0 bg-menu p-5 font-display shadow-[inset_0_0_0_0.5px_var(--color-edge),0_24px_64px_#00000080] sm:max-w-none [[data-slot=dialog-overlay]:has(~&)]:bg-[#0000008C]!",
        className
      )}
      initialFocus={(openType) => openType === "keyboard"}
      showCloseButton={false}
      {...props}
    />
  );
}
