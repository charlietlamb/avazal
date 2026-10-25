import type { Conversation } from "@avazal/schema/chat";
import type { ConversationId } from "@avazal/schema/chat-ids";
import { PanelToaster } from "@avazal/ui/components/sonner";
import { type CSSProperties, useState } from "react";
import type { ChatData } from "@/chat/chat-data";
import {
  conversationSpeaker,
  conversationTitle,
  membersById,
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
import { ChannelDialogsHost } from "@/components/chat/channels/channel-dialogs-host";
import { ChatAlerts } from "@/components/chat/chat-alerts";
import { ChatCommandSource } from "@/components/chat/chat-command-source";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/chat-context";
import { ChatMain } from "@/components/chat/chat-main";
import { ChatRail } from "@/components/chat/chat-rail";
import { ChatSidebar } from "@/components/chat/chat-sidebar";
import { ChatTabBar } from "@/components/chat/chat-tab-bar";
import { ConnectCard } from "@/components/chat/connect-card";
import { ConversationDetails } from "@/components/chat/details/conversation-details";
import { MessageActionsProvider } from "@/components/chat/message-actions-context";
import { MessageDialogs } from "@/components/chat/message-dialogs";
import { PreferencesDialog } from "@/components/chat/prefs/preferences-dialog";
import { ProfilePane } from "@/components/chat/profile/profile-pane";
import type { SidebarUserInfo } from "@/components/shell/account-menu-items";
import { AppPanel } from "@/components/shell/app-panel";
import { AppSidebarProvider } from "@/components/shell/app-sidebar-provider";

const NO_PREVIEW_TABS: readonly ConversationId[] = [];
const WITH_SIDEBAR = { "--sidebar-width": "300px" } as CSSProperties;

export interface ChatScreenProps {
  readonly actions: MessageActions;
  readonly alerts?: boolean;
  readonly data: ChatData;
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
    withFiles,
    workspaceId: connection?.workspace.id ?? null,
    workspaceName: connection?.workspace.name ?? null,
  };
};

export function ChatScreen({
  actions,
  alerts = false,
  data,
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
  const openTabs = useChatTabs({
    current: shownConversation === null ? null : stripTab(shownConversation),
    preview,
    workspaceId: connection?.workspace.id ?? null,
  });
  const chatCommands = useRunChatCommand({
    activeId: current,
    onClose: openTabs.close,
    tabs: openTabs.tabs,
  });
  useChatDesktopCommands(chatCommands.run);
  const conversation = shownConversation;
  const connecting =
    connection === null &&
    !data.connection.loading &&
    data.connectable !== null;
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
              loading={data.connection.loading}
              rail={
                <ChatRail
                  loading={data.connection.loading}
                  now={now}
                  provider={connection?.workspace.provider ?? CONNECTABLE}
                  user={user}
                />
              }
              rows={data.sidebar.data?.rows ?? null}
              view={view}
            />
            <AppPanel
              bar={
                <ChatTabBar
                  onClose={openTabs.close}
                  tabs={openTabs.tabs}
                  view={view}
                />
              }
              overlay={<PanelToaster />}
            >
              {connecting ? (
                <div className="flex min-h-0 flex-1 items-start justify-center overflow-y-auto p-6 pt-12">
                  <ConnectCard />
                </div>
              ) : (
                <div className="flex min-h-0 min-w-0 flex-1">
                  <ChatMain
                    conversation={conversation}
                    data={data}
                    view={view}
                  />
                  {panes.profile === null ? null : (
                    <ProfilePane memberId={panes.profile} />
                  )}
                </div>
              )}
            </AppPanel>
          </AppSidebarProvider>
          <ChatCommandSource
            rows={rows}
            run={chatCommands.run}
            show={chatCommands.show}
          />
          <MessageDialogs />
          <ChannelDialogsHost />
          {panes.details === null || conversation === null ? null : (
            <ConversationDetails
              conversation={conversation}
              detail={data.detail}
              tab={panes.details}
            />
          )}
          {panes.prefs === null ? null : (
            <PreferencesDialog page={panes.prefs} />
          )}
          {alerts ? <ChatAlerts rows={rows} view={view} /> : null}
        </MessageActionsProvider>
      </ChatDisplayContext>
    </ChatDirectoryContext>
  );
}
