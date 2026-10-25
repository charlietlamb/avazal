import type { Conversation } from "@avazal/schema/chat";
import type { ActivityItem, SidebarRow } from "@avazal/schema/chat-api";
import { plainText } from "@avazal/schema/chat-rich-text";
import { chatDay, chatDayKey } from "@/chat/chat-time";
import type { ChatView } from "@/chat/chat-view";
import { shortcodeText } from "@/chat/emoji";

export interface ActivityRowModel {
  readonly conversation: Conversation | null;
  readonly item: ActivityItem;
  readonly key: string;
  readonly preview: string;
  readonly target: ChatView;
  readonly unread: boolean;
}

export interface ActivityDay {
  readonly key: string;
  readonly label: string;
  readonly rows: readonly ActivityRowModel[];
}

export const isThreadReply = (item: ActivityItem) =>
  item.message.thread !== null &&
  item.message.thread.rootId !== item.message.id;

const targetOf = (item: ActivityItem): ChatView => ({
  kind: "conversation",
  conversationId: item.message.conversationId,
  threadId:
    isThreadReply(item) && item.message.thread
      ? item.message.thread.rootId
      : null,
});

const previewOf = (item: ActivityItem) => {
  const text = shortcodeText(plainText(item.message.content));
  return item.kind === "reaction" && item.emoji !== null
    ? `${shortcodeText(`:${item.emoji}:`)} on “${text}”`
    : text;
};

export const activityDays = (
  items: readonly ActivityItem[],
  conversations: readonly Conversation[],
  rows: readonly SidebarRow[],
  now: Date,
  timeZone?: string
): readonly ActivityDay[] => {
  const byId = new Map(
    conversations.map((entry) => [entry.id, entry] as const)
  );
  const remaining = new Map(
    rows.map((row) => [row.conversation.id, row.unread] as const)
  );
  const days: ActivityDay[] = [];
  for (const item of items) {
    const left = remaining.get(item.message.conversationId) ?? 0;
    remaining.set(item.message.conversationId, Math.max(0, left - 1));
    const row: ActivityRowModel = {
      key: `${item.kind}:${item.message.conversationId}:${item.message.id}:${item.actorId ?? ""}:${item.emoji ?? ""}`,
      item,
      conversation: byId.get(item.message.conversationId) ?? null,
      preview: previewOf(item),
      target: targetOf(item),
      unread: left > 0,
    };
    const key = chatDayKey(item.at, timeZone);
    const last = days.at(-1);
    if (last?.key === key) {
      days[days.length - 1] = { ...last, rows: [...last.rows, row] };
    } else {
      days.push({ key, label: chatDay(item.at, now, timeZone), rows: [row] });
    }
  }
  return days;
};
