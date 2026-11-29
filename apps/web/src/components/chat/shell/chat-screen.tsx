import type { Conversation } from "@avazal/schema/chat/chat";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { DEFAULT_SECTIONS } from "@avazal/schema/chat/sidebar/sections";
import { PanelToaster } from "@avazal/ui/components/toast/sonner";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { useSearch } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useState } from "react";
import { openedThread, requestedOpen } from "@/chat/activity/activity-open";
import { listedThreads } from "@/chat/activity/open-thread";
import { panelKey, type TabEntry } from "@/chat/channels/conversation-tabs";
import { useChatDesktopCommands } from "@/chat/commands/use-chat-desktop-commands";
import { useRunChatCommand } from "@/chat/commands/use-run-chat-command";
import { CONNECTABLE } from "@/chat/connect/provider-display";
import type { ChatData } from "@/chat/data/chat-data";
import {
  conversationSpeaker,
  conversationTitle,
} from "@/chat/directory/chat-directory";
import type { MessageActions } from "@/chat/messages/message-mutations";
import {
  EMPTY_MESSAGE_UI,
  type MessageUi,
} from "@/chat/messages/message-ui-store";
import { conversationPanel } from "@/chat/search/chat-search-patches";
import { chatStripTab } from "@/chat/tabs/chat-strip-tab";
import { useChatTabs } from "@/chat/tabs/use-chat-tabs";
import { type ChatPanes, NO_PANES } from "@/chat/view/chat-panes";
import type { ChatView } from "@/chat/view/chat-view";
import { ChannelDialogsHost } from "@/components/chat/channels/channel-dialogs-host";
import { ConversationDetails } from "@/components/chat/details/conversation-details";
import { MessageDialogs } from "@/components/chat/message/message-dialogs";
import { ChatRail } from "@/components/chat/rail/chat-rail";
import { ChatCommandSource } from "@/components/chat/shell/chat-command-source";
import { ChatPanelBody } from "@/components/chat/shell/chat-panel-body";
import { ChatScope } from "@/components/chat/shell/chat-scope";
import { ChatTabBar } from "@/components/chat/shell/chat-tab-bar";
import { useChatDirectoryValue } from "@/components/chat/shell/use-chat-directory-value";
import { ChatSidebar } from "@/components/chat/sidebar/chat-sidebar";
import { OutboxReconnect } from "@/components/chat/stream/outbox/outbox-reconnect";
import { useTitledTabs } from "@/components/chat/tabs/conversation/use-conversation-tabs";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { AppPanel } from "@/components/shell/app-panel";
import { AppSidebarProvider } from "@/components/shell/app-sidebar-provider";
import type { RailUnread } from "@/components/shell/rail/rail-spaces";

const NO_PREVIEW_TABS: readonly ConversationId[] = [];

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
  const directory = useChatDirectoryValue(data, now, withFiles);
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
  const { inPane } = usePaneScope();
  return (
    <ChatScope actions={actions} directory={directory} messageUi={messageUi}>
      <AppSidebarProvider>
        {inPane ? null : (
          <ChatSidebar
            connection={connection}
            connections={data.workspaces}
            followed={listedThreads(
              data,
              openedThread(requestedOpen(view) ?? null)
            )}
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
      {children}
    </ChatScope>
  );
}
