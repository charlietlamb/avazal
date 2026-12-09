import type { ProfilePhotoRequest } from "@avazal/schema/chat/profile-photo";
import { useRef, useState } from "react";
import { useOperationOutcome } from "@/chat/data/use-operation-outcome";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { ChatWorkspaceRequired } from "@/chat/workspace/chat-workspace-required";
import { photoBytes } from "@/components/chat/profile/photo/photo-crop";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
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
        throw new ChatWorkspaceRequired("UpdatePhoto");
      }
      return backend.setMyPhoto(workspaceId, request);
    },
    "Could not confirm the photo change",
    "inline"
  );
  const { unresolved, onRejected } = useOperationOutcome(save.error);
  const allowed = operations?.profilePhoto._tag === "Available";
  const prepareAndSave = async (source: HTMLCanvasElement | null) => {
    onError(null);
    const request = await photoRequest(source).catch(() => null);
    if (request === null) {
      onError(PREPARE_FAILED);
      return;
    }
    await save.mutateAsync(request).then(onDone, () => undefined);
  };
  const submit = async (source: HTMLCanvasElement | null) => {
    if (!allowed || unresolved || submitting.current) {
      return;
    }
    submitting.current = true;
    setPreparing(true);
    await prepareAndSave(source).finally(() => {
      submitting.current = false;
      setPreparing(false);
    });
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
