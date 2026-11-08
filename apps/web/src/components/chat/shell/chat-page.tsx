import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { useQuery } from "@tanstack/react-query";
import { useChatData } from "@/chat/data/use-chat-data";
import { useMessageMutations } from "@/chat/messages/message-mutations";
import { useChatEvents } from "@/chat/realtime/use-chat-events";
import { useRealtimeHeartbeat } from "@/chat/realtime/use-realtime";
import type { ChatPanes } from "@/chat/view/chat-panes";
import type { ChatView } from "@/chat/view/chat-view";
import { ChatScreen } from "@/components/chat/shell/chat-screen";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import { useMailEvents } from "@/mail/data/use-mail-events";
import { inboxUnread, inboxUnreadQuery } from "@/mail/inbox/inbox-unread";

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
    />
  );
}
