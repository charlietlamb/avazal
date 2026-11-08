import type { ConversationId } from "@avazal/schema/chat/ids";
import type {
  Attachment,
  TaskPreview,
} from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { fieldWithRole } from "@avazal/schema/tasks/tasks";
import { validateChatSearch } from "@/chat/search/chat-search";
import { taskItemParam } from "@/chat/surfaces/task-item";
import type { ChatSearchInput } from "@/chat/view/chat-view";

const UNTITLED = "Untitled";

export const taskPreviewTitle = (preview: TaskPreview) => {
  const field = fieldWithRole(preview.fields, "title");
  const value = field === undefined ? undefined : preview.task.values[field.id];
  const title = value?._tag === "Text" ? plainText(value.rich).trim() : "";
  return title === "" ? UNTITLED : title;
};

export const taskPreviewSearch =
  (conversation: ConversationId, preview: TaskPreview) =>
  (prev: ChatSearchInput) => {
    const item = taskItemParam({
      fileId: preview.sourceId,
      itemId: preview.task.id,
    });
    return validateChatSearch(
      prev.conversation === conversation
        ? { ...prev, item }
        : { workspace: prev.workspace, conversation, item }
    );
  };

export const taskPreviewsOf = (
  attachments: readonly Attachment[]
): ReadonlyMap<string, TaskPreview> =>
  new Map(
    attachments.flatMap((attachment) =>
      attachment._tag === "TaskPreview"
        ? [[attachment.url, attachment] as const]
        : []
    )
  );
