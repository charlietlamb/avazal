import type { StreamItem } from "@/chat/messages/stream-items";

type MessageItem = Extract<StreamItem, { kind: "message" }>;

const steppable = (item: StreamItem | undefined): item is MessageItem =>
  item?.kind === "message" &&
  item.message.kind !== "system" &&
  item.message.deletedAt === null;

export const stepMessage = (
  items: readonly StreamItem[],
  from: number,
  by: 1 | -1
) => {
  for (let index = from + by; index >= 0 && index < items.length; index += by) {
    const item = items[index];
    if (steppable(item)) {
      return { index, message: item.message };
    }
  }
  return null;
};
