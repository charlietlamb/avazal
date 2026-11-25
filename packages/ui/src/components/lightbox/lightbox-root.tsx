import { DialogPresenceContext } from "@avazal/ui/components/ui/dialog/dialog-presence-context";
import { toastHostRef } from "@avazal/ui/lib/notifications/toast-host";
import { LIGHTBOX } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { type ReactNode, use, useCallback, useRef, useState } from "react";

export function LightboxRoot({
  children,
  label,
  onClose,
  open,
}: {
  readonly children: ReactNode;
  readonly label: string;
  readonly onClose: () => void;
  readonly open?: boolean;
}) {
  const popup = useRef<HTMLDivElement>(null);
  const [claimToasts] = useState(toastHostRef);
  const popupRef = useCallback(
    (node: HTMLDivElement | null) => {
      popup.current = node;
      claimToasts(node);
    },
    [claimToasts]
  );
  const presence = use(DialogPresenceContext);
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
      onOpenChangeComplete={(next) => {
        if (!next) {
          presence?.onExited();
        }
      }}
      open={open ?? presence?.open ?? true}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Popup
          aria-label={label}
          className={cn(
            LIGHTBOX,
            "fixed inset-0 z-50 flex flex-col bg-media-backdrop outline-none backdrop-blur-md"
          )}
          data-lightbox=""
          initialFocus={popup}
          ref={popupRef}
        >
          {children}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
