import { Dialog, DialogContent } from "@avazal/ui/components/ui/dialog/dialog";
import {
  DIALOG_FRAME,
  DIALOG_FRAME_WIDTH,
  type DialogFrameWidth,
} from "@avazal/ui/lib/styles/overlays/dialog-frame-styles";
import { cn } from "@avazal/ui/lib/utils";
import { type ComponentProps, useRef } from "react";

const FIRST_FIELD =
  "input:not([type=hidden]):not(:disabled), textarea:not(:disabled)";

const openerOf = (focused: Element | null) => {
  const menuTrigger = focused
    ?.closest("[role=menu]")
    ?.getAttribute("aria-labelledby");
  const element = menuTrigger ? document.getElementById(menuTrigger) : focused;
  return element instanceof HTMLElement ? element : null;
};

export function DialogFrameRoot({
  className,
  disablePointerDismissal,
  finalFocus,
  initialFocus,
  onClose,
  open,
  pending = false,
  ref,
  width,
  ...props
}: Omit<ComponentProps<typeof DialogContent>, "showCloseButton"> & {
  readonly disablePointerDismissal?: boolean;
  readonly onClose: () => void;
  readonly open?: boolean;
  readonly pending?: boolean;
  readonly width: DialogFrameWidth;
}) {
  const popup = useRef<HTMLDivElement | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Dialog
      disablePointerDismissal={disablePointerDismissal}
      onOpenChange={(next, event) => {
        if (!next && pending) {
          event.cancel();
        } else if (!next) {
          onClose();
        }
      }}
      open={open}
    >
      <DialogContent
        className={cn(DIALOG_FRAME.root, DIALOG_FRAME_WIDTH[width], className)}
        finalFocus={
          finalFocus ??
          (() => (opener.current?.isConnected ? opener.current : true))
        }
        initialFocus={(openType) => {
          opener.current = openerOf(document.activeElement);
          if (typeof initialFocus === "function") {
            return initialFocus(openType);
          }
          if (typeof initialFocus === "object" && initialFocus !== null) {
            return initialFocus.current ?? true;
          }
          return (
            initialFocus ??
            [
              ...(popup.current?.querySelectorAll<HTMLElement>(FIRST_FIELD) ??
                []),
            ].find((field) => field.checkVisibility()) ??
            true
          );
        }}
        ref={(node) => {
          popup.current = node;
          if (typeof ref === "function") {
            return ref(node);
          }
          if (ref) {
            ref.current = node;
          }
        }}
        showCloseButton={false}
        {...props}
      />
    </Dialog>
  );
}
