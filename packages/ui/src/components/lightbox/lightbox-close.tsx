import { LightboxAction } from "@avazal/ui/components/lightbox/lightbox-action";
import { MEDIA_GLYPH } from "@avazal/ui/lib/media/video-player-styles";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { XIcon } from "@phosphor-icons/react";

export function LightboxClose() {
  return (
    <>
      <span aria-hidden="true" className="mx-1.5 h-5 w-px bg-media-ink/20" />
      <DialogPrimitive.Close
        render={
          <LightboxAction label="Close">
            <XIcon className={MEDIA_GLYPH} />
          </LightboxAction>
        }
      />
    </>
  );
}
