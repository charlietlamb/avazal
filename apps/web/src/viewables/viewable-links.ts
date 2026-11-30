import type { Attachment } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { richTextRefUrls } from "@avazal/schema/refs/link-urls";
import { prefixOf } from "@avazal/schema/refs/object-id";
import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import { refOf } from "@/objects/ref-queries";

const isViewableRef = (ref: ObjectRef) =>
  (ref._tag === "RemoteFile" && ref.provider === "slack") ||
  (ref._tag === "ChatList" && ref.item !== null) ||
  (ref._tag === "Avazal" && prefixOf(ref.id) === "aart");

export const viewableLinksOf = (
  content: RichText,
  attachments: readonly Attachment[]
) =>
  [...new Set(richTextRefUrls(content))].flatMap((url) => {
    const ref = refOf(url);
    if (ref === null || !isViewableRef(ref)) {
      return [];
    }
    const previewed =
      ref._tag === "ChatList" &&
      attachments.some(
        (attachment) =>
          attachment._tag === "TaskPreview" &&
          attachment.sourceId === ref.fileId &&
          attachment.task.id === ref.item
      );
    return previewed ? [] : [{ ref, url }];
  });
