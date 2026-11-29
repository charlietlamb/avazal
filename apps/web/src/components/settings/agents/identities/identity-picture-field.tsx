import { makePicture } from "@avazal/schema/agents/identity";
import { Button } from "@avazal/ui/components/buttons/button";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import { Effect } from "effect";
import { type ReactNode, useRef, useState } from "react";
import { PHOTO_ACCEPT } from "@/components/chat/profile/photo/decode-photo";
import { usePhotoImage } from "@/components/chat/profile/photo/use-photo-image";
import { IdentityAvatar } from "@/components/settings/agents/identities/identity-avatar";
import { PictureCrop } from "@/components/settings/agents/identities/picture-crop";
import type { IdentityForm } from "@/settings/agents/use-agent-identities";

const PRESETS = 4;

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
  const [presets] = useState(() => [
    values.picture,
    ...Array.from({ length: PRESETS - 1 }, () => Effect.runSync(makePicture)),
  ]);
  const choose = (picture: string) => {
    form.setFieldValue("picture", picture);
    form.setFieldValue("photo", undefined);
  };
  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3">
      <div className="flex flex-col items-start gap-2.5">
        <IdentityAvatar
          className={cn(
            "rounded-xl",
            photo.error !== null && "ring-2 ring-destructive",
            photo.pending && "opacity-50"
          )}
          handle={values.handle}
          name={values.name}
          picture={values.picture}
          size={56}
          src={values.photo}
        />
        <div className="flex gap-1.5">
          {presets.map((preset, index) => (
            <button
              aria-label={`Preset picture ${index + 1}`}
              aria-pressed={
                values.photo === undefined && values.picture === preset
              }
              className="rounded-tile ring-1 ring-border aria-pressed:ring-2 aria-pressed:ring-ink aria-pressed:ring-offset-1 aria-pressed:ring-offset-menu"
              key={preset}
              onClick={() => choose(preset)}
              type="button"
            >
              <IdentityAvatar
                handle={values.handle}
                name={values.name}
                picture={preset}
                size={16}
              />
            </button>
          ))}
        </div>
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
          type="file"
        />
        <Button
          className="h-auto px-0 text-xs"
          onClick={() => input.current?.click()}
          size="mail-sm"
          type="button"
          variant="quiet"
        >
          Upload
        </Button>
      </div>
      <div className="flex flex-col gap-2.5">{children}</div>
      {photo.pending ? (
        <p className="col-span-2 text-ink-muted text-xs">Preparing picture…</p>
      ) : null}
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
        />
      )}
    </div>
  );
}
