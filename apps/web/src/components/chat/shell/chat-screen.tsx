import { NO_SIDEBAR_THREADS } from "@avazal/schema/chat/api/read";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import type { ChatOrg, Conversation, Member } from "@avazal/schema/chat/chat";
import { DEFAULT_HISTORY_DAYS } from "@avazal/schema/chat/chat";
import type { ChatProviderId, ConversationId } from "@avazal/schema/chat/ids";
import { DEFAULT_SECTIONS } from "@avazal/schema/chat/sidebar/sections";
import { PanelToaster } from "@avazal/ui/components/toast/sonner";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { useSearch } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import { listedThreads, openThread } from "@/chat/activity/open-thread";
import { panelKey, type TabEntry } from "@/chat/channels/conversation-tabs";
import { useChatDesktopCommands } from "@/chat/commands/use-chat-desktop-commands";
import { useRunChatCommand } from "@/chat/commands/use-run-chat-command";
import { CONNECTABLE } from "@/chat/connect/provider-display";
import type { ChatData } from "@/chat/data/chat-data";
import {
  conversationSpeaker,
  conversationTitle,
  type Members,
  membersById,
} from "@/chat/directory/chat-directory";
import { type EmojiSet, emojiSet } from "@/chat/emoji/emoji";
import type { MessageActions } from "@/chat/messages/message-mutations";
import {
  EMPTY_MESSAGE_UI,
  type MessageUi,
} from "@/chat/messages/message-ui-store";
import { conversationPanel } from "@/chat/search/chat-search-patches";
import { chatStripTab } from "@/chat/tabs/chat-strip-tab";
import { useChatTabs } from "@/chat/tabs/use-chat-tabs";
import { ChatDisplayContext } from "@/chat/view/chat-display";
import { type ChatPanes, NO_PANES } from "@/chat/view/chat-panes";
import type { ChatView } from "@/chat/view/chat-view";
import { useChatPreferences } from "@/chat/view/use-chat-preferences";
import { workspaceState } from "@/chat/workspace/workspace-state";
import { ChannelDialogsHost } from "@/components/chat/channels/channel-dialogs-host";
import { ConversationDetails } from "@/components/chat/details/conversation-details";
import { MessageActionsProvider } from "@/components/chat/message/message-actions-context";
import { MessageDialogs } from "@/components/chat/message/message-dialogs";
import { NotificationsDialog } from "@/components/chat/prefs/notifications-dialog";
import { ChatRail } from "@/components/chat/rail/chat-rail";
import { ChatCommandSource } from "@/components/chat/shell/chat-command-source";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/shell/chat-context";
import { ChatPanelBody } from "@/components/chat/shell/chat-panel-body";
import { ChatTabBar } from "@/components/chat/shell/chat-tab-bar";
import { ChatSidebar } from "@/components/chat/sidebar/chat-sidebar";
import { OutboxReconnect } from "@/components/chat/stream/outbox/outbox-reconnect";
import { useTitledTabs } from "@/components/chat/tabs/conversation/use-conversation-tabs";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { AppPanel } from "@/components/shell/app-panel";
import { AppSidebarProvider } from "@/components/shell/app-sidebar-provider";
import type { RailUnread } from "@/components/shell/rail/rail-spaces";
import { useStableCallbacks } from "@/lib/use-stable-callbacks";
import { useGrowingMap, useStableMap } from "@/lib/use-stable-map";

const NO_PREVIEW_TABS: readonly ConversationId[] = [];
const NO_MEMBERS: readonly Member[] = [];

export interface ChatScreenProps {
  readonly actions: MessageActions;
  readonly children?: ReactNode;
  readonly data: ChatData;
  readonly messageUi?: MessageUi;
  readonly now: Date;
  readonly panes?: ChatPanes;
  readonly previewTabs?: readonly ConversationId[];
  readonly railUnread: RailUnread;
  readonly user: SidebarUserInfo | null;
  readonly view: ChatView;
  readonly withFiles: boolean;
}

const directoryOf = ({
  connectable,
  connection,
  conversations,
  emoji,
  members,
  now,
  orgs,
  withFiles,
}: {
  readonly connectable: readonly ChatProviderId[] | null;
  readonly connection: WorkspaceConnection | null;
  readonly conversations: ReadonlyMap<string, Conversation>;
  readonly emoji: EmojiSet;
  readonly members: Members;
  readonly now: Date;
  readonly orgs: readonly ChatOrg[] | undefined;
  readonly withFiles: boolean;
}): ChatDirectory => ({
  capabilities: connection?.workspace.capabilities ?? null,
  ...(connection?.account.operations
    ? { operations: connection.account.operations }
    : {}),
  connectable: connectable ?? [],
  conversations,
  emoji,
  me: connection?.account.memberId ?? null,
  members,
  now,
  orgs: orgs ?? [],
  ownAppId: connection?.workspace.ownAppId ?? null,
  plan: connection?.workspace.plan ?? null,
  historyDays: connection?.workspace.historyDays ?? DEFAULT_HISTORY_DAYS,
  provider: connection?.workspace.provider ?? null,
  sendingPaused:
    connection !== null && workspaceState(connection) === "disconnected",
  withFiles,
  workspaceId: connection?.workspace.id ?? null,
  workspaceName: connection?.workspace.name ?? null,
});

export function ChatScreen({
  actions,
  children,
  data,
  railUnread,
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
  const conversations = useStableMap(
    new Map(
      rows.map(
        (row) => [row.conversation.externalId, row.conversation] as const
      )
    )
  );
  const members = useGrowingMap(
    membersById(
      data.sidebar.data?.members ?? NO_MEMBERS,
      data.messages.data?.members ?? NO_MEMBERS,
      data.thread.data?.members ?? NO_MEMBERS
    )
  );
  const emoji = useMemo(() => emojiSet(data.emoji), [data.emoji]);
  const orgs = data.sidebar.data?.orgs;
  const directory = useMemo(
    () =>
      directoryOf({
        connectable: data.connectable,
        connection,
        conversations,
        emoji,
        members,
        now,
        orgs,
        withFiles,
      }),
    [
      data.connectable,
      connection,
      conversations,
      emoji,
      members,
      now,
      orgs,
      withFiles,
    ]
  );
  const stripTab = (target: Conversation, shown?: TabEntry) =>
    chatStripTab(
      target,
      target.workspaceId,
      conversationTitle(target, directory.members),
      conversationSpeaker(target, directory.members, directory.me)?.imageUrl ??
        null,
      shown
    );
  const [preview] = useState(() =>
    previewTabs.length === 0
      ? null
      : previewTabs.flatMap((id) => {
          const target = byId.get(id);
          return target === undefined ? [] : [stripTab(target)];
        })
  );
  const conversation =
    current === null
      ? null
      : (byId.get(current) ?? data.messages.data?.conversation ?? null);
  const panel = panelKey(conversationPanel(useSearch({ strict: false })));
  const shownTab = useTitledTabs(conversation, directory).find(
    ({ key }) => key === panel
  );
  const currentTab =
    conversation === null ? null : stripTab(conversation, shownTab);
  const activeId = currentTab?.id ?? current;
  const tabActions = useChatTabs({
    activeId,
    current: currentTab,
    preview,
  });
  const chatCommands = useRunChatCommand({
    activeId,
    closeTab: tabActions.close,
  });
  useChatDesktopCommands(chatCommands.run);
  const { preferences } = useChatPreferences();
  const openedThread = openThread(view, data.threads.data);
  const { inPane } = usePaneScope();
  const messageActions = useStableCallbacks(actions);
  return (
    <ChatDirectoryContext value={directory}>
      <ChatDisplayContext value={preferences}>
        <MessageActionsProvider actions={messageActions} initial={messageUi}>
          <AppSidebarProvider>
            {inPane ? null : (
              <ChatSidebar
                connection={connection}
                connections={data.workspaces}
                followed={{
                  more: data.moreThreads,
                  open: openedThread,
                  page: listedThreads(data, openedThread),
                }}
                linking={data.linking}
                loading={data.connection.loading}
                rail={
                  <ChatRail
                    active={view.kind === "activity" ? "notifications" : "chat"}
                    loading={data.connection.loading}
                    now={now}
                    provider={connection?.workspace.provider ?? CONNECTABLE}
                    unread={railUnread}
                    user={user}
                  />
                }
                rows={data.sidebar.data?.rows ?? null}
                sections={data.sidebar.data?.sections ?? DEFAULT_SECTIONS}
                slackSidebar={data.sidebar.data?.slackSidebar ?? null}
                threads={data.sidebar.data?.threads ?? NO_SIDEBAR_THREADS}
                view={view}
              />
            )}
            <AppPanel
              bar={<ChatTabBar actions={tabActions} activeId={activeId} />}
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
          {conversation === null ? null : (
            <DialogPresence value={panes.details}>
              {(tab) => (
                <ConversationDetails
                  conversation={conversation}
                  detail={data.detail}
                  tab={tab}
                />
              )}
            </DialogPresence>
          )}
          <DialogPresence value={panes.prefs !== null}>
            {() => <NotificationsDialog />}
          </DialogPresence>
          {children}
        </MessageActionsProvider>
      </ChatDisplayContext>
    </ChatDirectoryContext>
  );
}
