import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import type { ChatPanes } from "@/chat/chat-panes";
import type { ChatView } from "@/chat/chat-view";
import { useMessageMutations } from "@/chat/message-mutations";
import { useChatData } from "@/chat/use-chat-data";
import { useChatEvents } from "@/chat/use-chat-events";
import { useRealtimeHeartbeat } from "@/chat/use-realtime";
import { ChatScreen } from "@/components/chat/chat-screen";
import { useSessionUser } from "@/lib/auth-client";
import { useMailEvents } from "@/mail/use-mail-events";

const NO_TABS = [] as const;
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
      alerts
      data={data}
      now={now}
      panes={panes}
      tabs={{ fallback: NO_TABS, storageKey: "avazal:chat-tabs" }}
      user={user}
      view={view}
      withFiles
    />
  );
}
