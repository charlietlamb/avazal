import type { Member } from "@avazal/schema/chat";
import { Button } from "@avazal/ui/components/button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { DialogFrame } from "@avazal/ui/components/dialog-frame";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { useRef, useState } from "react";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { OperationFailure } from "@/components/chat/operation-failure";
import { PHOTO_ACCEPT } from "@/components/chat/profile/decode-photo";
import { drawPhoto } from "@/components/chat/profile/photo-crop";
import { PhotoCropSliders } from "@/components/chat/profile/photo-crop-sliders";
import { usePhotoImage } from "@/components/chat/profile/use-photo-image";
import { usePhotoSave } from "@/components/chat/profile/use-photo-save";
import { startChatConnect } from "@/errors/show-error-toast";
import { MemberPhoto } from "./member-photo";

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
    <>
      {confirmRemove ? (
        <ConfirmDialog
          confirmLabel="Remove photo"
          description="Your current photo will be removed from Slack and Avazal."
          destructive
          onClose={() => setConfirmRemove(false)}
          onConfirm={() => submit(null)}
          open
          title="Remove profile photo?"
        />
      ) : null}
      <ChatDialog
        onClose={onClose}
        open={!confirmRemove}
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
                  drawPhoto(node, image, photo.crop);
                }
              }}
            />
          ) : (
            <MemberPhoto className="size-70 rounded-lg" member={member} />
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
        {allowed ? null : (
          <div className="flex flex-col items-start gap-2">
            <p className="text-ink-subtle text-xs">
              Reconnect Slack with permission to update your profile.
            </p>
            <Button
              onClick={() => startChatConnect("slack")}
              size="mail"
              type="button"
              variant="line"
            >
              Reconnect Slack
            </Button>
          </div>
        )}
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
      </ChatDialog>
    </>
  );
}
