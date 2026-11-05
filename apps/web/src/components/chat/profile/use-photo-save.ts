import type { ProfilePhotoRequest } from "@avazal/schema/chat-profile-photo";
import { useRef, useState } from "react";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { useOperationOutcome } from "@/chat/use-operation-outcome";
import { useChatDirectory } from "@/components/chat/chat-context";
import { photoBytes } from "@/components/chat/profile/photo-crop";
import { useMeMutation } from "@/components/chat/status/use-my-profile";

const PREPARE_FAILED =
  "Could not prepare or save this photo. Check the result before trying again.";

const photoRequest = async (
  source: HTMLCanvasElement | null
): Promise<ProfilePhotoRequest> =>
  source === null
    ? { _tag: "Remove" }
    : {
        _tag: "Upload",
        mimeType: "image/png",
        image: await photoBytes(source),
      };

export function usePhotoSave({
  onDone,
  onError,
}: {
  readonly onDone: () => void;
  readonly onError: (message: string | null) => void;
}) {
  const backend = useDirectoryBackend();
  const { workspaceId, operations } = useChatDirectory();
  const [preparing, setPreparing] = useState(false);
  const submitting = useRef(false);
  const save = useMeMutation(
    (request: ProfilePhotoRequest) => {
      if (!workspaceId) {
        throw new Error("No workspace selected");
      }
      return backend.setMyPhoto(workspaceId, request);
    },
    "Could not confirm the photo change",
    "inline"
  );
  const { unresolved, onRejected } = useOperationOutcome(save.error);
  const allowed = operations?.profilePhoto._tag === "Available";
  const submit = async (source: HTMLCanvasElement | null) => {
    if (!allowed || unresolved || submitting.current) {
      return;
    }
    submitting.current = true;
    setPreparing(true);
    onError(null);
    try {
      const request = await photoRequest(source).catch(() => null);
      if (request === null) {
        onError(PREPARE_FAILED);
        return;
      }
      await save.mutateAsync(request).then(onDone, () => undefined);
    } finally {
      submitting.current = false;
      setPreparing(false);
    }
  };
  return {
    allowed,
    busy: save.isPending || preparing,
    onRejected,
    save,
    submit,
    unresolved,
  };
}
