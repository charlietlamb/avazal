import type { ConversationId } from "@avazal/schema/chat/ids";
import { displayText } from "@avazal/schema/chat/messages/emoji-text";
import type {
  Attachment,
  TaskPreview,
} from "@avazal/schema/chat/messages/message";
import { fieldWithRole } from "@avazal/schema/tasks/tasks";
import { validateChatSearch } from "@/chat/search/chat-search";
import { type TaskItem, taskItemParam } from "@/chat/surfaces/task-item";
import type { ChatSearchInput } from "@/chat/view/chat-view";

const UNTITLED = "Untitled";

export const taskPreviewTitle = (preview: TaskPreview) => {
  const field = fieldWithRole(preview.fields, "title");
  const value = field === undefined ? undefined : preview.task.values[field.id];
  const title = value?._tag === "Text" ? displayText(value.rich).trim() : "";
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

const seeds = new Map<string, TaskPreview>();

export const seedTaskPreview = (preview: TaskPreview) =>
  seeds.set(
    taskItemParam({ fileId: preview.sourceId, itemId: preview.task.id }),
    preview
  );

export const seededTaskPreview = (item: TaskItem) =>
  seeds.get(taskItemParam(item));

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
