import type { ActivityItem, SidebarRow } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { type DayGroup, groupByDay } from "@/chat/chat-time";
import type { ChatView } from "@/chat/view/chat-view";

export interface ActivityRowModel {
  readonly conversation: Conversation | null;
  readonly item: ActivityItem;
  readonly key: string;
  readonly preview: string;
  readonly target: ChatView;
  readonly unread: boolean;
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
): readonly DayGroup<ActivityRowModel>[] => {
  const byId = new Map(
    conversations.map((entry) => [entry.id, entry] as const)
  );
  const remaining = new Map(
    rows.map((row) => [row.conversation.id, row.unread] as const)
  );
  const models = items.map((item): ActivityRowModel => {
    const left = remaining.get(item.message.conversationId) ?? 0;
    remaining.set(item.message.conversationId, Math.max(0, left - 1));
    return {
      key: `${item.kind}:${item.message.conversationId}:${item.message.id}:${item.actorId ?? ""}:${item.emoji ?? ""}`,
      item,
      conversation: byId.get(item.message.conversationId) ?? null,
      preview: previewOf(item),
      target: targetOf(item),
      unread: left > 0,
    };
  });
  return groupByDay(models, (model) => model.item.at, now, timeZone);
};
