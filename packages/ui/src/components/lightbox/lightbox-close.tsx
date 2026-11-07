import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { XIcon } from "@phosphor-icons/react";

export function LightboxClose() {
  return (
    <DialogPrimitive.Close
      render={<IconButton aria-label="Close" size="lg" variant="toolbar" />}
    >
      <XIcon className="size-3.5" />
    </DialogPrimitive.Close>
  );
}
