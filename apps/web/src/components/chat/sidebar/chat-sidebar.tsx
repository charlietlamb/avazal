import type { SidebarRow, ThreadsPage } from "@avazal/schema/chat/api/read";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import type { SidebarSection } from "@avazal/schema/chat/sidebar/sections";
import type { SlackSidebarPrefs } from "@avazal/schema/chat/sidebar/slack-sidebar";
import { PanelFrame } from "@avazal/ui/components/panel-frame/panel-frame";
import { Sidebar } from "@avazal/ui/components/ui/sidebar/sidebar";
import { type ReactNode, useRef } from "react";
import { requestedOpen } from "@/chat/activity/activity-open";
import { useMarkConversationRead } from "@/chat/messages/use-mark-conversation-read";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import type { ChatView } from "@/chat/view/chat-view";
import {
  conversationSearch,
  useChatNavigate,
} from "@/chat/view/use-chat-navigate";
import {
  slackHistoryUnavailable,
  type WorkspaceState,
} from "@/chat/workspace/workspace-state";
import { ActivitySidebar } from "@/components/chat/activity/sidebar/activity-sidebar";
import { SlackHistoryImportNotice } from "@/components/chat/connect/slack-history-import-notice";
import { SYNC_CARD } from "@/components/chat/connect/sync-card-class";
import { ChatSidebarHead } from "@/components/chat/sidebar/chat-sidebar-head";
import { ChatSidebarNav } from "@/components/chat/sidebar/chat-sidebar-nav";
import { SidebarSections } from "@/components/chat/sidebar/sections/sidebar-sections";
import { SidebarNotice } from "@/components/chat/sidebar/sidebar-notice";
import { SidebarPlaceholder } from "@/components/chat/sidebar/sidebar-placeholder";
import { useSidebarGroups } from "@/components/chat/sidebar/use-sidebar-groups";
import { useShortcutCommand } from "@/keyboard/use-command-keys";
import { usePaneId } from "@/panes/pane-context";
import { MAIN_PANE } from "@/panes/pane-layout";
import { focusPane } from "@/panes/pane-store";

const missingSlackHistory = (
  connection: WorkspaceConnection | null,
  state: WorkspaceState | null
) =>
  connection !== null && state === "live" && slackHistoryUnavailable(connection)
    ? connection
    : null;

export function ChatSidebar({
  connection,
  connections,
  followed,
  linking,
  loading,
  rail,
  rows,
  sections,
  slackSidebar,
  view,
}: {
  readonly connection: WorkspaceConnection | null;
  readonly connections: readonly WorkspaceConnection[];
  readonly followed: ThreadsPage | null;
  readonly linking: boolean;
  readonly loading: boolean;
  readonly rail: ReactNode;
  readonly rows: readonly SidebarRow[] | null;
  readonly sections: readonly SidebarSection[];
  readonly slackSidebar: SlackSidebarPrefs | null;
  readonly view: ChatView;
}) {
  const activeId = view.kind === "conversation" ? view.conversationId : null;
  const { groups, holdJump, jumpBack, newestId, state, syncOf } =
    useSidebarGroups({
      activeId,
      connection,
      openId:
        view.kind === "activity" ? (view.conversationId ?? null) : activeId,
      rows: rows ?? [],
      sections,
      slackSidebar,
    });
  const history = missingSlackHistory(connection, state);
  const navigate = useChatNavigate();
  const inPane = usePaneId() !== null;
  const markRead = useMarkConversationRead();
  const scroller = useRef<HTMLDivElement>(null);
  useShortcutCommand(
    "chat.jumpNewest",
    () => {
      if (newestId === null) {
        if (jumpBack) {
          navigate(patchChatSearch(jumpBack()));
        }
      } else if (connection !== null) {
        holdJump(newestId, view);
        markRead({
          conversationId: newestId,
          workspaceId: connection.workspace.id,
        });
        navigate(conversationSearch(newestId));
      }
      focusPane(MAIN_PANE, true);
    },
    {
      anyPane: true,
      disabled: inPane || (newestId === null && jumpBack === null),
    }
  );
  return (
    <Sidebar className="chat-sidebar-divider" rail={rail}>
      <PanelFrame.Sidebar className="pt-0" data-design="chat-sidebar">
        {view.kind === "activity" && connection !== null ? (
          <ActivitySidebar
            requested={requestedOpen(view)}
            rows={rows}
            tab={view.tab}
            threads={followed}
          />
        ) : (
          <>
            <ChatSidebarHead
              connection={connection}
              connections={connections}
              linking={linking}
              view={view}
              waiting={loading && connection === null}
            />
            {connection === null ? <SidebarPlaceholder /> : null}
            {connection === null ? null : (
              <div
                className="relative flex min-h-0 flex-1 flex-col overflow-y-auto"
                ref={scroller}
              >
                <ChatSidebarNav
                  view={view}
                  workspaceId={connection.workspace.id}
                />
                {rows === null ? null : (
                  <SidebarSections
                    activeId={activeId}
                    groups={groups}
                    newestId={newestId}
                    scroller={scroller}
                    syncOf={syncOf}
                  />
                )}
              </div>
            )}
          </>
        )}
        {connection === null || state === null ? null : (
          <div className="shrink-0 pt-2 empty:hidden">
            <SidebarNotice
              connection={connection}
              rows={rows ?? []}
              state={state}
            />
          </div>
        )}
        {history === null ? null : (
          <SlackHistoryImportNotice
            className={SYNC_CARD}
            connection={history}
          />
        )}
      </PanelFrame.Sidebar>
    </Sidebar>
  );
}
