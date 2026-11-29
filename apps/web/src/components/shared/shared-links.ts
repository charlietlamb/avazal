import type { SharedObject } from "@avazal/schema/shared/api";
import { validateChatSearch } from "@/chat/search/chat-search";
import { taskItemParam } from "@/chat/surfaces/task-item";

export const appSearchOf = (object: SharedObject) =>
  validateChatSearch({
    conversation: object.conversationId,
    panel: `list:${object.fileId}`,
    item:
      object._tag === "Item"
        ? taskItemParam({ fileId: object.fileId, itemId: object.itemId })
        : undefined,
  });

export const sharedListId = (object: SharedObject) => `lst_${object.fileId}`;

export const requestAccessHref = (id: string) =>
  `/?${new URLSearchParams({ from: id })}`;
