import type { Member } from "@avazal/schema/chat/chat";
import { Button } from "@avazal/ui/components/buttons/button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { useRef, useState } from "react";
import { SlackPermissionNotice } from "@/components/chat/connect/slack-permission-notice";
import { OperationFailure } from "@/components/chat/feedback/operation-failure";
import { PHOTO_ACCEPT } from "@/components/chat/profile/photo/decode-photo";
import { MemberPhoto } from "@/components/chat/profile/photo/member-photo";
import { drawPhoto } from "@/components/chat/profile/photo/photo-crop";
import { PhotoCropSliders } from "@/components/chat/profile/photo/photo-crop-sliders";
import { usePhotoImage } from "@/components/chat/profile/photo/use-photo-image";
import { usePhotoSave } from "@/components/chat/profile/photo/use-photo-save";

export function PhotoDialog({
  member,
  onClose,
}: {
  readonly member: Member;
  readonly onClose: () => void;
}) {
  const photo = usePhotoImage();
  const { allowed, busy, onRejected, save, submit, unresolved } = usePhotoSave({
    onDone: onClose,
    onError: photo.fail,
  });
  const [confirmRemove, setConfirmRemove] = useState(false);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const locked = !allowed || unresolved || busy;
  const { image } = photo;
  return (
    <DialogPanel
      onClose={onClose}
      pending={busy}
      title="Change profile photo"
      width="picker"
    >
      <div className="flex justify-center">
        {image ? (
          <canvas
            aria-label="Profile photo crop preview"
            className="size-70 rounded-lg"
            ref={(node) => {
              canvas.current = node;
              if (node) {
                const error = drawPhoto(node, image, photo.crop);
                if (error !== null) {
                  canvas.current = null;
                  photo.failCrop(error);
                }
              }
            }}
          />
        ) : (
          <MemberPhoto
            className="size-70 rounded-lg"
            member={member}
            width={280}
          />
        )}
      </div>
      <input
        accept={PHOTO_ACCEPT}
        aria-label="Choose profile photo"
        className="sr-only"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          if (picked) {
            event.target.value = "";
            photo.pick(picked);
          }
        }}
        ref={input}
        type="file"
      />
      <div className="flex justify-center gap-2">
        <Button
          disabled={locked}
          onClick={() => input.current?.click()}
          size="mail"
          variant="line"
        >
          Choose photo
        </Button>
        <Button
          disabled={locked || !member.avatarUrl}
          onClick={() => setConfirmRemove(true)}
          size="mail"
          variant="quiet"
        >
          Remove photo
        </Button>
      </div>
      {image ? (
        <PhotoCropSliders
          crop={photo.crop}
          disabled={busy}
          onChange={photo.setCrop}
        />
      ) : null}
      {allowed ? null : <SlackPermissionNotice purpose="update your profile" />}
      {save.isError ? (
        <OperationFailure
          error={save.error}
          onConfirmed={onClose}
          onRejected={onRejected}
          title={
            unresolved
              ? "Refresh to confirm the photo"
              : "Could not update the photo"
          }
        />
      ) : null}
      {photo.error && !save.isError ? (
        <DialogFrame.Failure
          reason={photo.error}
          title="Could not prepare the photo"
        />
      ) : null}
      <DialogFooter
        disabled={!(image && allowed) || unresolved}
        label="Save photo"
        onCancel={onClose}
        onConfirm={() => {
          if (canvas.current) {
            submit(canvas.current).catch(() => undefined);
          }
        }}
        pending={busy}
        pendingLabel="Saving…"
      />
      <DialogPresence value={confirmRemove}>
        {() => (
          <ConfirmDialog
            confirmLabel="Remove photo"
            description="Your current photo will be removed from Slack and Avazal."
            onClose={() => setConfirmRemove(false)}
            onConfirm={() => submit(null)}
            title="Remove profile photo?"
            tone="destructive"
          />
        )}
      </DialogPresence>
    </DialogPanel>
  );
}
