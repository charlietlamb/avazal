import { ExternalId } from "@avazal/schema/chat/ids";
import { Option, Schema } from "effect";
import type { ConversationPanel } from "@/chat/view/chat-view";

export interface TaskItem {
  readonly fileId: ExternalId;
  readonly itemId: ExternalId;
}

const SEPARATOR = ":";
const decodeExternal = Schema.decodeUnknownOption(ExternalId);

export const taskItemOf = (search: {
  readonly item?: unknown;
}): TaskItem | null => {
  const [file, item, ...rest] =
    typeof search.item === "string" ? search.item.split(SEPARATOR) : [];
  const fileId = Option.getOrNull(decodeExternal(file));
  const itemId = Option.getOrNull(decodeExternal(item));
  return fileId === null || itemId === null || rest.length > 0
    ? null
    : { fileId, itemId };
};

export const taskItemParam = (item: TaskItem) =>
  `${item.fileId}${SEPARATOR}${item.itemId}`;

export const taskItemSearch =
  (item: TaskItem | null) =>
  <Search extends object>(prev: Search) => ({
    ...prev,
    item: item === null ? undefined : taskItemParam(item),
    ...(item === null ? {} : { thread: undefined }),
  });

export const sidePaneItem = (
  item: TaskItem | null,
  panel: ConversationPanel
): TaskItem | null =>
  item === null || (panel.kind === "list" && panel.fileId === item.fileId)
    ? null
    : item;
