import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { type ReactNode, useRef } from "react";

export function LightboxRoot({
  children,
  label,
  onClose,
  open,
}: {
  readonly children: ReactNode;
  readonly label: string;
  readonly onClose: () => void;
  readonly open: boolean;
}) {
  const popup = useRef<HTMLDivElement>(null);
  return (
    <DialogPrimitive.Root
      onOpenChange={(next, details) => {
        if (next) {
          return;
        }
        if (document.fullscreenElement !== null) {
          details.cancel();
          document.exitFullscreen().catch(() => undefined);
          return;
        }
        onClose();
      }}
      open={open}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Popup
          aria-label={label}
          className="fixed inset-0 z-50 flex flex-col bg-media-backdrop outline-none backdrop-blur-md"
          data-lightbox=""
          initialFocus={popup}
          ref={popup}
        >
          {children}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
