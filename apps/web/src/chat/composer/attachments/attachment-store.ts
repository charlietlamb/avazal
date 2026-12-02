import type { DraftKey } from "@avazal/schema/chat/messages/saved";
import { revokePreview } from "@/chat/composer/attachments/attachment-preview";
import type { ComposerAttachment } from "@/chat/composer/editor/composer-state";
import { isSentPreview } from "@/chat/composer/sending/sent-previews";

type Attachments = readonly ComposerAttachment[];

export interface AttachmentStore {
  readonly get: () => Attachments;
  readonly set: (next: (current: Attachments) => Attachments) => void;
  readonly subscribe: (listener: () => void) => () => void;
}

export const attachmentStore = (initial: Attachments = []): AttachmentStore => {
  let attachments = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => attachments,
    set: (next) => {
      const updated = next(attachments);
      if (updated === attachments) {
        return;
      }
      attachments = updated;
      for (const listener of [...listeners]) {
        listener();
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

export const clearAttachments = (store: AttachmentStore) => {
  for (const { preview } of store.get()) {
    if (!isSentPreview(preview)) {
      revokePreview(preview);
    }
  }
  store.set(() => []);
};

const drafts = new Map<string, AttachmentStore>();

export const draftAttachments = (key: DraftKey): AttachmentStore => {
  const id = `${key.conversationId}:${key.threadRootId ?? ""}`;
  const known = drafts.get(id);
  if (known !== undefined) {
    return known;
  }
  const store = attachmentStore();
  drafts.set(id, store);
  return store;
};
