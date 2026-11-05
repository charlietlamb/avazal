import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { useQuery } from "@tanstack/react-query";
import type { ChatPanes } from "@/chat/chat-panes";
import type { ChatView } from "@/chat/chat-view";
import { useMessageMutations } from "@/chat/message-mutations";
import { useChatData } from "@/chat/use-chat-data";
import { useChatEvents } from "@/chat/use-chat-events";
import { useRealtimeHeartbeat } from "@/chat/use-realtime";
import { ChatAlerts } from "@/components/chat/chat-alerts";
import { ChatScreen } from "@/components/chat/chat-screen";
import { useSessionUser } from "@/lib/auth-session-actions";
import { inboxUnread, inboxUnreadQuery } from "@/mail/inbox-unread";
import { useMailEvents } from "@/mail/use-mail-events";

const NO_WORKSPACES = [] as const;

export function ChatPage({
  panes,
  view,
  workspace,
}: {
  readonly panes: ChatPanes;
  readonly view: ChatView;
  readonly workspace: ChatWorkspaceId | undefined;
}) {
  const now = useMailEvents();
  const user = useSessionUser();
  const data = useChatData(view, workspace);
  const inbox = useQuery(inboxUnreadQuery());
  const workspaceId = data.connection.data?.workspace.id ?? null;
  useChatEvents(workspaceId);
  useRealtimeHeartbeat(workspaceId === null ? NO_WORKSPACES : [workspaceId]);
  const actions = useMessageMutations(
    workspaceId,
    data.connection.data?.account.memberId ?? null
  );
  return (
    <ChatScreen
      actions={actions}
      data={data}
      mailUnread={inboxUnread(inbox.data)}
      now={now}
      panes={panes}
      user={user}
      view={view}
      withFiles
    >
      <ChatAlerts rows={data.sidebar.data?.rows ?? []} view={view} />
    </ChatScreen>
  );
}
