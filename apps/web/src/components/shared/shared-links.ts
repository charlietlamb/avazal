import { linkOptions } from "@tanstack/react-router";
import { validateAgentsSearch } from "@/agents/agents-search";
import { validateChatSearch } from "@/chat/search/chat-search";
import { taskItemParam } from "@/chat/surfaces/task-item";
import type {
  AccessibleObject,
  ListObject,
} from "@/components/shared/shared-api";
import { validateFilesSearch } from "@/documents/files/files-search";

export const documentLink = (id: string) =>
  linkOptions({
    to: "/w/files",
    search: validateFilesSearch({ document: id }),
  });

export const runLink = (id: string) =>
  linkOptions({ to: "/w/agents", search: validateAgentsSearch({ run: id }) });

const listLink = (object: ListObject) =>
  linkOptions({
    to: "/w/chat",
    search: validateChatSearch({
      conversation: object.conversationId,
      panel: `list:${object.fileId}`,
      item:
        object._tag === "Item"
          ? taskItemParam({ fileId: object.fileId, itemId: object.itemId })
          : undefined,
    }),
  });

export const appLinkOf = (id: string, object: AccessibleObject) => {
  switch (object._tag) {
    case "Doc":
      return documentLink(id);
    case "Run":
      return runLink(id);
    default:
      return listLink(object);
  }
};

export const sharedListId = (object: ListObject) => `lst_${object.fileId}`;

export const requestAccessHref = (id: string) =>
  `/?${new URLSearchParams({ from: id })}`;
