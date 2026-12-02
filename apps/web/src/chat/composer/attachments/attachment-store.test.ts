import { expect, spyOn, test } from "bun:test";
import { SlackFileId } from "@avazal/schema/chat/ids";
import {
  attachmentStore,
  clearAttachments,
  removeAttachments,
} from "@/chat/composer/attachments/attachment-store";
import { uploadedAttachment } from "@/chat/composer/editor/composer-state";
import {
  dropSentPreview,
  keepSentPreview,
  sentPreview,
} from "@/chat/composer/sending/sent-previews";

test("clearing attachments preserves an image owned by the sent preview cache", () => {
  const fileId = SlackFileId.make("F1STOREIMAGE");
  const image = {
    ...uploadedAttachment({
      fileId,
      name: "a.png",
      mimeType: "image/png",
      size: 1,
    }),
    preview: {
      _tag: "Image",
      url: "blob:sent-image",
      width: 4,
      height: 3,
    } as const,
  };
  const store = attachmentStore([image]);
  const revoke = spyOn(URL, "revokeObjectURL");
  try {
    keepSentPreview(fileId, image.preview);
    removeAttachments(store, (attachment) => attachment.id === image.id);
    store.set(() => [image]);
    clearAttachments(store);
    expect(store.get()).toEqual([]);
    expect(sentPreview(fileId)?.url).toBe(image.preview.url);
    expect(revoke).not.toHaveBeenCalled();
    dropSentPreview(fileId);
    expect(revoke.mock.calls).toEqual([[image.preview.url]]);
  } finally {
    dropSentPreview(fileId);
    revoke.mockRestore();
  }
});
