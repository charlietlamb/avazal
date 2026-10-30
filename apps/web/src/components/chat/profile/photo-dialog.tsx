import type { Member } from "@avazal/schema/chat";
import {
  type ProfilePhotoRequest,
  validateProfilePhotoInput,
} from "@avazal/schema/chat-profile-photo";
import { Button } from "@avazal/ui/components/button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { DialogFrame } from "@avazal/ui/components/dialog-frame";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { useEffect, useRef, useState } from "react";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { useOperationOutcome } from "@/chat/use-operation-outcome";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { OperationFailure } from "@/components/chat/operation-failure";
import { useMeMutation } from "@/components/chat/status/use-my-profile";
import { startChatConnect } from "@/errors/show-error-toast";
import { MemberPhoto } from "./member-photo";
import { drawPhoto, type PhotoCrop, photoBytes } from "./photo-crop";

const INITIAL_CROP: PhotoCrop = { zoom: 1, x: 0.5, y: 0.5 };
const TYPES = new Set(["image/png", "image/jpeg", "image/gif"]);

export function PhotoDialog({
  member,
  onClose,
}: {
  readonly member: Member;
  readonly onClose: () => void;
}) {
  const backend = useDirectoryBackend();
  const { workspaceId, operations } = useChatDirectory();
  const [file, setFile] = useState<File | null>(null);
  const [image, setImage] = useState<ImageBitmap | null>(null);
  const [crop, setCrop] = useState(INITIAL_CROP);
  const [error, setError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const submitting = useRef(false);
  const activeImage = useRef<ImageBitmap | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const save = useMeMutation((request: ProfilePhotoRequest) => {
    if (!workspaceId) {
      throw new Error("No workspace selected");
    }
    return backend.setMyPhoto(workspaceId, request);
  }, "Could not confirm the photo change");
  const { unresolved, onRejected } = useOperationOutcome(save.error);
  const allowed = operations?.profilePhoto._tag === "Available";
  useEffect(() => {
    let disposed = false;
    let bitmap: ImageBitmap | null = null;
    setImage(null);
    if (file) {
      validateProfilePhotoInput(file)
        .then((size) => {
          if (disposed) {
            return null;
          }
          if (!size) {
            throw new Error("Unsupported image dimensions");
          }
          return createImageBitmap(file);
        })
        .then((decoded) => {
          if (!decoded) {
            return;
          }
          bitmap = decoded;
          if (disposed) {
            decoded.close();
            return;
          }
          if (
            decoded.width < 1 ||
            decoded.height < 1 ||
            decoded.width > 8192 ||
            decoded.height > 8192
          ) {
            decoded.close();
            bitmap = null;
            setError("Choose an image up to 8192 pixels on each side.");
            return;
          }
          setCrop(INITIAL_CROP);
          activeImage.current = decoded;
          setImage(decoded);
        })
        .catch(() => {
          if (!disposed) {
            setError(
              "This image could not be opened. Choose a PNG, JPEG or GIF."
            );
          }
        });
    }
    return () => {
      disposed = true;
      if (activeImage.current === bitmap) {
        activeImage.current = null;
      }
      bitmap?.close();
    };
  }, [file]);
  useEffect(() => {
    if (canvas.current && image && activeImage.current === image) {
      drawPhoto(canvas.current, image, crop);
    }
  }, [image, crop]);
  const submit = async (remove = false) => {
    if (!allowed || unresolved || submitting.current) {
      return;
    }
    submitting.current = true;
    setPreparing(true);
    try {
      let request: ProfilePhotoRequest = { _tag: "Remove" };
      if (!remove) {
        const preview = canvas.current;
        if (!(image && preview)) {
          return;
        }
        request = {
          _tag: "Upload",
          mimeType: "image/png",
          image: await photoBytes(preview),
        };
      }
      await save.mutateAsync(request);
      onClose();
    } catch (cause) {
      if (cause instanceof Error && !save.isError) {
        setError(
          "Could not prepare or save this photo. Check the result before trying again."
        );
      }
    } finally {
      submitting.current = false;
      setPreparing(false);
    }
  };
  return (
    <>
      {confirmRemove ? (
        <ConfirmDialog
          confirmLabel="Remove photo"
          description="Your current photo will be removed from Slack and Avazal."
          destructive
          onClose={() => setConfirmRemove(false)}
          onConfirm={() => submit(true)}
          open
          title="Remove profile photo?"
        />
      ) : null}
      <ChatDialog
        onClose={onClose}
        open={!confirmRemove}
        pending={save.isPending || preparing}
        title="Change profile photo"
        width="picker"
      >
        <div className="flex justify-center">
          {image ? (
            <canvas
              aria-label="Profile photo crop preview"
              className="size-70 rounded-lg"
              ref={canvas}
            />
          ) : (
            <MemberPhoto className="size-70 rounded-lg" member={member} />
          )}
        </div>
        <input
          accept="image/png,image/jpeg,image/gif"
          aria-label="Choose profile photo"
          className="sr-only"
          onChange={(event) => {
            const picked = event.target.files?.[0];
            if (!picked) {
              return;
            }
            event.target.value = "";
            if (!TYPES.has(picked.type) || picked.size > 10 * 1024 * 1024) {
              setError("Choose a PNG, JPEG or GIF up to 10 MB.");
              return;
            }
            setError(null);
            setFile(picked);
          }}
          ref={input}
          type="file"
        />
        <div className="flex justify-center gap-2">
          <Button
            disabled={!allowed || unresolved || save.isPending || preparing}
            onClick={() => input.current?.click()}
            size="mail"
            variant="line"
          >
            Choose photo
          </Button>
          <Button
            disabled={
              !allowed ||
              unresolved ||
              save.isPending ||
              preparing ||
              !member.avatarUrl
            }
            onClick={() => {
              setConfirmRemove(true);
            }}
            size="mail"
            variant="quiet"
          >
            Remove photo
          </Button>
        </div>
        {image ? (
          <div className="flex flex-col gap-2">
            {(["zoom", "x", "y"] as const).map((key) => (
              <label
                className="flex items-center gap-3 text-ink-muted text-xs"
                key={key}
              >
                <span className="w-20">
                  {{ zoom: "Zoom", x: "Horizontal", y: "Vertical" }[key]}
                </span>
                <input
                  className="min-w-0 flex-1 accent-current"
                  disabled={save.isPending || preparing}
                  max={key === "zoom" ? 3 : 1}
                  min={key === "zoom" ? 1 : 0}
                  onChange={(event) =>
                    setCrop((current) => ({
                      ...current,
                      [key]: Number(event.target.value),
                    }))
                  }
                  step={0.01}
                  type="range"
                  value={crop[key]}
                />
              </label>
            ))}
          </div>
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
        {error && !save.isError ? (
          <DialogFrame.Failure
            reason={error}
            title="Could not prepare the photo"
          />
        ) : null}
        <DialogFooter
          disabled={!(image && allowed) || unresolved}
          label="Save photo"
          onCancel={onClose}
          onConfirm={() => {
            submit().catch(() => undefined);
          }}
          pending={save.isPending || preparing}
          pendingLabel="Saving…"
        />
      </ChatDialog>
    </>
  );
}
