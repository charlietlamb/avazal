import { cn } from "@avazal/ui/lib/utils";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import type { ComponentProps } from "react";

export function DialogPopup({
  className,
  ...props
}: ComponentProps<typeof BaseDialog.Popup>) {
  return (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop className="fixed inset-0 bg-[#0000008C]" />
      <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
        <BaseDialog.Popup
          className={cn(
            "pointer-events-auto flex w-140 shrink-0 flex-col gap-4 rounded-[14px] bg-menu p-5 shadow-[inset_0_0_0_0.5px_var(--color-edge),0_24px_64px_#00000080] outline-none",
            className
          )}
          initialFocus={(openType) => openType === "keyboard"}
          {...props}
        />
      </div>
    </BaseDialog.Portal>
  );
}
