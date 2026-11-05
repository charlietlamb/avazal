import type { Conversation } from "@avazal/schema/chat";
import { DEFAULT_HISTORY_DAYS } from "@avazal/schema/chat";
import type { ConversationId } from "@avazal/schema/chat-ids";
import { DEFAULT_SECTIONS } from "@avazal/schema/chat-sidebar-sections";
import { PanelToaster } from "@avazal/ui/components/sonner";
import type { ReactNode } from "react";
import { type CSSProperties, useState } from "react";
import type { ChatData } from "@/chat/chat-data";
import {
  conversationSpeaker,
  conversationTitle,
  membersById,
  unreadTotal,
} from "@/chat/chat-directory";
import { ChatDisplayContext } from "@/chat/chat-display";
import { type ChatPanes, NO_PANES } from "@/chat/chat-panes";
import { chatStripTab } from "@/chat/chat-strip-tab";
import type { ChatView } from "@/chat/chat-view";
import { emojiSet } from "@/chat/emoji";
import type { MessageActions } from "@/chat/message-mutations";
import { EMPTY_MESSAGE_UI, type MessageUi } from "@/chat/message-ui-store";
import { CONNECTABLE } from "@/chat/provider-display";
import { useChatDesktopCommands } from "@/chat/use-chat-desktop-commands";
import { useChatPreferences } from "@/chat/use-chat-preferences";
import { useChatTabs } from "@/chat/use-chat-tabs";
import { useRunChatCommand } from "@/chat/use-run-chat-command";
import { workspaceState } from "@/chat/workspace-state";
import { ChannelDialogsHost } from "@/components/chat/channels/channel-dialogs-host";
import { ChatAlerts } from "@/components/chat/chat-alerts";
import { ChatCommandSource } from "@/components/chat/chat-command-source";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/chat-context";
import { ChatPanelBody } from "@/components/chat/chat-panel-body";
import { ChatRail } from "@/components/chat/chat-rail";
import { ChatSidebar } from "@/components/chat/chat-sidebar";
import { ChatTabBar } from "@/components/chat/chat-tab-bar";
import { ConversationDetails } from "@/components/chat/details/conversation-details";
import { MessageActionsProvider } from "@/components/chat/message-actions-context";
import { MessageDialogs } from "@/components/chat/message-dialogs";
import { OutboxReconnect } from "@/components/chat/outbox-reconnect";
import { NotificationsDialog } from "@/components/chat/prefs/notifications-dialog";
import type { SidebarUserInfo } from "@/components/shell/account-menu-items";
import { AppPanel } from "@/components/shell/app-panel";
import { AppSidebarProvider } from "@/components/shell/app-sidebar-provider";

const NO_PREVIEW_TABS: readonly ConversationId[] = [];
const WITH_SIDEBAR = { "--sidebar-width": "300px" } as CSSProperties;

export interface ChatScreenProps {
  readonly actions: MessageActions;
  readonly alerts?: boolean;
  readonly children?: ReactNode;
  readonly data: ChatData;
  readonly mailUnread?: number;
  readonly messageUi?: MessageUi;
  readonly now: Date;
  readonly panes?: ChatPanes;
  readonly previewTabs?: readonly ConversationId[];
  readonly user: SidebarUserInfo | null;
  readonly view: ChatView;
  readonly withFiles: boolean;
}

const directoryOf = (
  data: ChatData,
  now: Date,
  withFiles: boolean
): ChatDirectory => {
  const connection = data.connection.data;
  const rows = data.sidebar.data?.rows ?? [];
  return {
    capabilities: connection?.workspace.capabilities ?? null,
    ...(connection?.account.operations
      ? { operations: connection.account.operations }
      : {}),
    connectable: data.connectable ?? [],
    conversations: new Map(
      rows.map(
        (row) => [row.conversation.externalId, row.conversation] as const
      )
    ),
    emoji: emojiSet(data.emoji),
    me: connection?.account.memberId ?? null,
    members: membersById(
      data.sidebar.data?.members ?? [],
      data.messages.data?.members ?? [],
      data.thread.data?.members ?? [],
      data.activity.data?.members ?? []
    ),
    now,
    orgs: data.sidebar.data?.orgs ?? [],
    ownAppId: connection?.workspace.ownAppId ?? null,
    plan: connection?.workspace.plan ?? null,
    historyDays: connection?.workspace.historyDays ?? DEFAULT_HISTORY_DAYS,
    provider: connection?.workspace.provider ?? null,
    sendingPaused:
      connection !== null && workspaceState(connection) === "disconnected",
    withFiles,
    workspaceId: connection?.workspace.id ?? null,
    workspaceName: connection?.workspace.name ?? null,
  };
};

export function ChatScreen({
  actions,
  children,
  alerts = false,
  data,
  mailUnread = 0,
  messageUi = EMPTY_MESSAGE_UI,
  now,
  panes = NO_PANES,
  previewTabs = NO_PREVIEW_TABS,
  user,
  view,
  withFiles,
}: ChatScreenProps) {
  const connection = data.connection.data;
  const rows = data.sidebar.data?.rows ?? [];
  const byId = new Map<string, Conversation>(
    rows.map((row) => [row.conversation.id, row.conversation] as const)
  );
  const current = view.kind === "conversation" ? view.conversationId : null;
  const directory = directoryOf(data, now, withFiles);
  const stripTab = (target: Conversation) =>
    chatStripTab(
      target,
      target.workspaceId,
      conversationTitle(target, directory.members),
      conversationSpeaker(target, directory.members, directory.me)?.imageUrl ??
        null
    );
  const [preview] = useState(() =>
    previewTabs.length === 0
      ? null
      : previewTabs.flatMap((id) => {
          const target = byId.get(id);
          return target === undefined ? [] : [stripTab(target)];
        })
  );
  const shownConversation =
    current === null
      ? null
      : (byId.get(current) ?? data.messages.data?.conversation ?? null);
  const tabActions = useChatTabs({
    activeId: current,
    current: shownConversation === null ? null : stripTab(shownConversation),
    preview,
  });
  const chatCommands = useRunChatCommand({
    activeId: current,
    closeTab: tabActions.close,
  });
  useChatDesktopCommands(chatCommands.run);
  const conversation = shownConversation;
  const { preferences } = useChatPreferences();
  return (
    <ChatDirectoryContext value={directory}>
      <ChatDisplayContext value={preferences}>
        <MessageActionsProvider actions={actions} initial={messageUi}>
          <AppSidebarProvider
            className="h-svh min-h-0 bg-background text-xs"
            style={WITH_SIDEBAR}
          >
            <ChatSidebar
              connection={connection}
              connections={data.workspaces}
              linking={data.linking}
              loading={data.connection.loading}
              rail={
                <ChatRail
                  loading={data.connection.loading}
                  now={now}
                  provider={connection?.workspace.provider ?? CONNECTABLE}
                  unread={{ chat: unreadTotal(rows), mail: mailUnread }}
                  user={user}
                />
              }
              rows={data.sidebar.data?.rows ?? null}
              sections={data.sidebar.data?.sections ?? DEFAULT_SECTIONS}
              slackSidebar={data.sidebar.data?.slackSidebar ?? null}
              view={view}
            />
            <AppPanel
              bar={<ChatTabBar actions={tabActions} view={view} />}
              overlay={<PanelToaster />}
            >
              <ChatPanelBody
                conversation={conversation}
                data={data}
                profile={panes.profile}
                view={view}
              />
            </AppPanel>
          </AppSidebarProvider>
          <ChatCommandSource run={chatCommands.run} show={chatCommands.show} />
          <MessageDialogs />
          <ChannelDialogsHost />
          <OutboxReconnect />
          {panes.details === null || conversation === null ? null : (
            <ConversationDetails
              conversation={conversation}
              detail={data.detail}
              tab={panes.details}
            />
          )}
          {panes.prefs === null ? null : <NotificationsDialog />}
          {alerts ? <ChatAlerts rows={rows} view={view} /> : null}
          {children}
        </MessageActionsProvider>
      </ChatDisplayContext>
    </ChatDirectoryContext>
  );
}
