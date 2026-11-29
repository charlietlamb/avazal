import type { SidebarRow, ThreadsPage } from "@avazal/schema/chat/api/read";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import type { SidebarSection } from "@avazal/schema/chat/sidebar/sections";
import type { SlackSidebarPrefs } from "@avazal/schema/chat/sidebar/slack-sidebar";
import { Sidebar } from "@avazal/ui/components/ui/sidebar/sidebar";
import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, useRef } from "react";
import { requestedOpen } from "@/chat/activity/activity-open";
import { useMarkConversationRead } from "@/chat/messages/use-mark-conversation-read";
import type { ChatView } from "@/chat/view/chat-view";
import {
  conversationSearch,
  useChatNavigate,
} from "@/chat/view/use-chat-navigate";
import { ActivitySidebar } from "@/components/chat/activity/sidebar/activity-sidebar";
import { ChatSidebarHead } from "@/components/chat/sidebar/chat-sidebar-head";
import { ChatSidebarNav } from "@/components/chat/sidebar/chat-sidebar-nav";
import { SidebarSections } from "@/components/chat/sidebar/sections/sidebar-sections";
import { SidebarNotice } from "@/components/chat/sidebar/sidebar-notice";
import { SidebarPlaceholder } from "@/components/chat/sidebar/sidebar-placeholder";
import { useSidebarGroups } from "@/components/chat/sidebar/use-sidebar-groups";
import { SIDEBAR_PANEL } from "@/components/shell/app-sidebar-style";
import { useShortcutCommand } from "@/keyboard/use-command-keys";
import { usePaneId } from "@/panes/pane-context";
import { MAIN_PANE } from "@/panes/pane-layout";
import { focusPane } from "@/panes/pane-store";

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
  const { groups, newestId, state, syncOf } = useSidebarGroups({
    activeId,
    connection,
    openId: view.kind === "activity" ? (view.conversationId ?? null) : activeId,
    rows: rows ?? [],
    sections,
    slackSidebar,
  });
  const navigate = useChatNavigate();
  const inPane = usePaneId() !== null;
  const markRead = useMarkConversationRead();
  const scroller = useRef<HTMLDivElement>(null);
  useShortcutCommand(
    "chat.jumpNewest",
    () => {
      if (newestId !== null && connection !== null) {
        markRead({
          conversationId: newestId,
          workspaceId: connection.workspace.id,
        });
        navigate(conversationSearch(newestId));
        focusPane(MAIN_PANE, true);
      }
    },
    { anyPane: true, disabled: inPane || newestId === null }
  );
  return (
    <Sidebar>
      <div className="flex h-full">
        {rail}
        <div className={cn(SIDEBAR_PANEL, "pt-0")} data-design="chat-sidebar">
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
              {connection === null || state === null ? null : (
                <div className="shrink-0 pt-2 empty:hidden">
                  <SidebarNotice
                    connection={connection}
                    rows={rows ?? []}
                    state={state}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </Sidebar>
  );
}
