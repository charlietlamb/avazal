import type { SidebarRow } from "@avazal/schema/chat-api";
import type { ChatView } from "@/chat/chat-view";
import { useChatNotifications } from "@/chat/use-chat-notifications";
import { useLaterReminders } from "@/chat/use-later-reminders";

export function ChatAlerts({
  rows,
  view,
}: {
  readonly rows: readonly SidebarRow[];
  readonly view: ChatView;
}) {
  useChatNotifications({
    muted: new Set(
      rows.filter((row) => row.muted).map((row) => row.conversation.id)
    ),
    view,
  });
  useLaterReminders();
  return null;
}
