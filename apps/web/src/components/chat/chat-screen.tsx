import type { Conversation } from "@avazal/schema/chat";
import type { ConversationId } from "@avazal/schema/chat-ids";
import { PanelToaster } from "@avazal/ui/components/sonner";
import { SidebarProvider } from "@avazal/ui/components/ui/sidebar-provider";
import type { CSSProperties } from "react";
import type { ChatData } from "@/chat/chat-data";
import { membersById } from "@/chat/chat-directory";
import { ChatDisplayContext } from "@/chat/chat-display";
import { type ChatPanes, NO_PANES } from "@/chat/chat-panes";
import type { ChatView } from "@/chat/chat-view";
import { emojiSet } from "@/chat/emoji";
import type { MessageActions } from "@/chat/message-mutations";
import { EMPTY_MESSAGE_UI, type MessageUi } from "@/chat/message-ui-store";
import { CONNECTABLE } from "@/chat/provider-display";
import { useChatDesktopCommands } from "@/chat/use-chat-desktop-commands";
import { useChatPreferences } from "@/chat/use-chat-preferences";
import { useChatTabs } from "@/chat/use-chat-tabs";
import { AppRail } from "@/components/chat/app-rail";
import { ChannelDialogsHost } from "@/components/chat/channels/channel-dialogs-host";
import { ChatAlerts } from "@/components/chat/chat-alerts";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/chat-context";
import { ChatMain } from "@/components/chat/chat-main";
import { ChatSidebar } from "@/components/chat/chat-sidebar";
import { ChatTabBar } from "@/components/chat/chat-tab-bar";
import { ConnectCard } from "@/components/chat/connect-card";
import { ConversationDetails } from "@/components/chat/details/conversation-details";
import { MessageActionsProvider } from "@/components/chat/message-actions-context";
import { MessageDialogs } from "@/components/chat/message-dialogs";
import { PreferencesDialog } from "@/components/chat/prefs/preferences-dialog";
import { ProfilePane } from "@/components/chat/profile/profile-pane";
import type { SidebarUserInfo } from "@/components/mail/sidebar-user";
import { AppPanel } from "@/components/shell/app-panel";

const RAIL_ONLY = { "--sidebar-width": "48px" } as CSSProperties;
const WITH_SIDEBAR = { "--sidebar-width": "300px" } as CSSProperties;

export interface ChatScreenProps {
  readonly actions: MessageActions;
  readonly alerts?: boolean;
  readonly data: ChatData;
  readonly messageUi?: MessageUi;
  readonly now: Date;
  readonly panes?: ChatPanes;
  readonly tabs: {
    readonly fallback: readonly ConversationId[];
    readonly storageKey: string;
  };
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
  tabs,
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
  const openTabs = useChatTabs(tabs.storageKey, current, tabs.fallback);
  useChatDesktopCommands({
    activeId: current,
    onClose: openTabs.close,
    tabs: openTabs.tabs,
  });
  const conversation =
    current === null
      ? null
      : (byId.get(current) ?? data.messages.data?.conversation ?? null);
  const connecting = connection === null && !data.connection.loading;
  const { preferences } = useChatPreferences();
  return (
    <ChatDirectoryContext value={directoryOf(data, now, withFiles)}>
      <ChatDisplayContext value={preferences}>
        <MessageActionsProvider actions={actions} initial={messageUi}>
          <SidebarProvider
            className="h-svh min-h-0 bg-background text-xs"
            style={connecting ? RAIL_ONLY : WITH_SIDEBAR}
          >
            <ChatSidebar
              connection={connection}
              connections={data.workspaces}
              rail={
                <AppRail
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
                  conversations={byId}
                  onClose={openTabs.close}
                  railOnly={connecting}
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
          </SidebarProvider>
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
