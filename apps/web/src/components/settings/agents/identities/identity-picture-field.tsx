import { makePicture } from "@avazal/schema/agents/identity";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import { Effect } from "effect";
import { type ReactNode, useRef } from "react";
import { PHOTO_ACCEPT } from "@/components/chat/profile/photo/decode-photo";
import { usePhotoImage } from "@/components/chat/profile/photo/use-photo-image";
import { IdentityAvatar } from "@/components/settings/agents/identities/identity-avatar";
import { IdentityPictureMenu } from "@/components/settings/agents/identities/identity-picture-menu";
import { PictureCrop } from "@/components/settings/agents/identities/picture-crop";
import type { IdentityForm } from "@/settings/agents/use-agent-identities";

export function IdentityPictureField({
  children,
  form,
}: {
  readonly children: ReactNode;
  readonly form: IdentityForm;
}) {
  const values = useStore(form.store, (state) => state.values);
  const photo = usePhotoImage();
  const input = useRef<HTMLInputElement>(null);
  const regenerate = () => {
    form.setFieldValue("picture", Effect.runSync(makePicture));
    form.setFieldValue("photo", undefined);
    form.setFieldValue("uploaded", false);
  };
  const removeUpload = () =>
    values.uploaded ? regenerate() : form.setFieldValue("photo", undefined);
  const uploaded = values.photo !== undefined || values.uploaded;
  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3">
      <IdentityPictureMenu
        busy={photo.pending}
        onRegenerate={regenerate}
        onRemove={uploaded ? removeUpload : undefined}
        onUpload={() => input.current?.click()}
      >
        <IdentityAvatar
          className={cn(
            "rounded-xl",
            photo.error !== null && "ring-2 ring-destructive"
          )}
          handle={values.handle}
          name={values.name}
          picture={values.picture}
          size={56}
          src={values.photo}
        />
      </IdentityPictureMenu>
      <input
        accept={PHOTO_ACCEPT}
        aria-label="Upload picture"
        className="sr-only"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = "";
          if (picked) {
            photo.pick(picked);
          }
        }}
        ref={input}
        tabIndex={-1}
        type="file"
      />
      <div className="flex flex-col gap-2.5">{children}</div>
      {photo.error === null ? null : (
        <p className="col-span-2 text-destructive text-xs" role="alert">
          {photo.error}
        </p>
      )}
      {photo.image === null ? null : (
        <PictureCrop
          crop={photo.crop}
          image={photo.image}
          onApply={(canvas) => {
            form.setFieldValue("photo", canvas.toDataURL("image/png"));
            photo.clear();
          }}
          onCancel={photo.clear}
          onChange={photo.setCrop}
          onError={photo.failCrop}
        />
      )}
    </div>
  );
}
