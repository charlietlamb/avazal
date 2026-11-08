import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  type AttachmentPreview,
  pendingPreview,
  revokePreview,
} from "@/chat/composer/attachments/attachment-preview";
import type { AttachmentStore } from "@/chat/composer/attachments/attachment-store";
import { probePreview } from "@/chat/composer/attachments/probe-preview";
import {
  type ComposerAttachment,
  type UploadState,
  withPreview,
  withUpload,
} from "@/chat/composer/editor/composer-state";
import { useChatWrite } from "@/chat/composer/sending/chat-write";
import {
  dropSentPreview,
  isSentPreview,
  keepSentPreview,
} from "@/chat/composer/sending/sent-previews";
import { rejectionOf } from "@/chat/surfaces/surface-errors";

const PASTED_NAME = "Pasted image.png";

const uploadReason = (error: unknown) =>
  rejectionOf(error)?.reason ?? "Upload failed";

const attachmentOf = (file: File): ComposerAttachment => ({
  id: crypto.randomUUID(),
  mimeType: file.type,
  name: file.name || PASTED_NAME,
  preview: pendingPreview(file.type),
  size: file.size,
  source: file,
  state: { _tag: "Uploading", progress: 0 },
});

export function useComposerUploads(
  workspaceId: ChatWorkspaceId,
  store: AttachmentStore
) {
  const { backend } = useChatWrite();
  const update = (id: string, upload: UploadState) =>
    store.set((attachments) => withUpload(attachments, id, upload));
  const start = (attachment: ComposerAttachment, source: Blob) => {
    const { id, name } = attachment;
    update(id, { _tag: "Uploading", progress: 0 });
    backend
      .upload(workspaceId, source, name, {
        onProgress: (progress) => update(id, { _tag: "Uploading", progress }),
      })
      .then(
        (file) => {
          const current = store.get().find((known) => known.id === id);
          if (current !== undefined) {
            keepSentPreview(file.fileId, current.preview);
          }
          update(id, { _tag: "Uploaded", file });
        },
        (error: unknown) =>
          update(id, { _tag: "Failed", reason: uploadReason(error) })
      );
  };
  const showPreview = (id: string, preview: AttachmentPreview) => {
    store.set((attachments) => withPreview(attachments, id, preview));
    const current = store.get().find((attachment) => attachment.id === id);
    if (current === undefined) {
      revokePreview(preview);
    } else if (current.state._tag === "Uploaded") {
      keepSentPreview(current.state.file.fileId, preview);
    }
  };
  const probe = (attachment: ComposerAttachment, source: Blob) => {
    if (attachment.preview._tag === "Probing") {
      probePreview(source, attachment.preview.media).then((preview) =>
        showPreview(attachment.id, preview)
      );
    }
  };
  return {
    attach: (files: readonly File[]) => {
      if (files.length === 0) {
        return;
      }
      const attachments = files.map(attachmentOf);
      store.set((current) => [...current, ...attachments]);
      attachments.forEach((attachment, index) => {
        const file = files[index];
        if (file !== undefined) {
          start(attachment, file);
          probe(attachment, file);
        }
      });
    },
    retry: (attachment: ComposerAttachment) => {
      if (attachment.state._tag === "Failed" && attachment.source !== null) {
        start(attachment, attachment.source);
      }
    },
    remove: (id: string) => {
      const gone = store.get().find((attachment) => attachment.id === id);
      store.set((current) =>
        current.filter((attachment) => attachment.id !== id)
      );
      if (gone?.state._tag === "Uploaded") {
        dropSentPreview(gone.state.file.fileId);
      }
      if (gone !== undefined) {
        revokePreview(gone.preview);
      }
    },
    clear: () => {
      for (const attachment of store.get()) {
        if (!isSentPreview(attachment.preview)) {
          revokePreview(attachment.preview);
        }
      }
      store.set(() => []);
    },
  };
}
