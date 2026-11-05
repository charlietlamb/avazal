import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import type { AttachmentStore } from "@/chat/composer/attachment-store";
import { useChatWrite } from "@/chat/composer/chat-write";
import {
  type ComposerAttachment,
  type UploadState,
  withUpload,
} from "@/chat/composer/composer-state";
import { rejectionOf } from "@/chat/surface-errors";

const PASTED_NAME = "Pasted image.png";

const uploadReason = (error: unknown) =>
  rejectionOf(error)?.reason ?? "Upload failed";

export function useComposerUploads(
  workspaceId: ChatWorkspaceId,
  store: AttachmentStore
) {
  const { backend } = useChatWrite();
  const update = (id: string, upload: UploadState) =>
    store.set((attachments) => withUpload(attachments, id, upload));
  const start = (id: string, name: string, source: Blob) => {
    update(id, { _tag: "Uploading", progress: 0 });
    backend
      .upload(workspaceId, source, name, {
        onProgress: (progress) => update(id, { _tag: "Uploading", progress }),
      })
      .then(
        (file) => update(id, { _tag: "Uploaded", file }),
        (error: unknown) =>
          update(id, { _tag: "Failed", reason: uploadReason(error), source })
      );
  };
  return {
    attach: (files: readonly File[]) => {
      if (files.length === 0) {
        return;
      }
      const attachments = files.map(
        (file): ComposerAttachment => ({
          id: crypto.randomUUID(),
          name: file.name || PASTED_NAME,
          size: file.size,
          state: { _tag: "Uploading", progress: 0 },
        })
      );
      store.set((current) => [...current, ...attachments]);
      attachments.forEach((attachment, index) => {
        const file = files[index];
        if (file !== undefined) {
          start(attachment.id, attachment.name, file);
        }
      });
    },
    retry: (attachment: ComposerAttachment) => {
      if (attachment.state._tag === "Failed") {
        start(attachment.id, attachment.name, attachment.state.source);
      }
    },
    remove: (id: string) =>
      store.set((current) =>
        current.filter((attachment) => attachment.id !== id)
      ),
  };
}
