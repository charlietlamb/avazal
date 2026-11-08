import { Sheet, SheetContent } from "@avazal/ui/components/ui/dialog/sheet";
import { SCRIM_BACKDROP } from "@avazal/ui/lib/popup";
import { SidePanelContext } from "@avazal/ui/lib/state/side-panel-context";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export function SidePanelRoot({
  children,
  initialFocus,
  onClose,
  open,
}: {
  readonly children: ReactNode;
  readonly initialFocus?: ComponentProps<typeof SheetContent>["initialFocus"];
  readonly onClose: () => void;
  readonly open: boolean;
}) {
  return (
    <Sheet
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
      open={open}
    >
      <SheetContent
        className={cn(
          "gap-0 border-0 bg-raised shadow-menu motion-reduce:transition-opacity sm:data-[side=right]:w-90 sm:data-[side=right]:rounded-panel sm:data-[side=right]:border-0",
          SCRIM_BACKDROP
        )}
        initialFocus={initialFocus}
        side="right"
      >
        <SidePanelContext value={onClose}>{children}</SidePanelContext>
      </SheetContent>
    </Sheet>
  );
}
