import type { SidebarRow, SidebarThreads } from "@avazal/schema/chat/api/read";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import type { SidebarSection } from "@avazal/schema/chat/sidebar/sections";
import type { SlackSidebarPrefs } from "@avazal/schema/chat/sidebar/slack-sidebar";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { Sidebar } from "@avazal/ui/components/ui/sidebar/sidebar";
import type { ReactNode } from "react";
import type { ChatView } from "@/chat/view/chat-view";
import {
  conversationSearch,
  useChatNavigate,
} from "@/chat/view/use-chat-navigate";
import { ActivitySidebar } from "@/components/chat/activity/sidebar/activity-sidebar";
import { ChatLink } from "@/components/chat/chat-link";
import { ChatSidebarNav } from "@/components/chat/sidebar/chat-sidebar-nav";
import { SidebarSections } from "@/components/chat/sidebar/sections/sidebar-sections";
import { SidebarNotice } from "@/components/chat/sidebar/sidebar-notice";
import { SidebarPlaceholder } from "@/components/chat/sidebar/sidebar-placeholder";
import { useSidebarGroups } from "@/components/chat/sidebar/use-sidebar-groups";
import { WorkspaceTitle } from "@/components/chat/workspace/workspace-title";
import { SearchIcon } from "@/components/icons/app-icons";
import { SIDEBAR_PANEL } from "@/components/shell/app-sidebar-style";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { useShortcutCommand } from "@/keyboard/use-command-keys";
import { usePaneId } from "@/panes/pane-context";
import { MAIN_PANE } from "@/panes/pane-layout";
import { focusPane } from "@/panes/pane-store";

export function ChatSidebar({
  connection,
  connections,
  linking,
  loading,
  rail,
  rows,
  sections,
  slackSidebar,
  threads,
  view,
}: {
  readonly connection: WorkspaceConnection | null;
  readonly connections: readonly WorkspaceConnection[];
  readonly linking: boolean;
  readonly loading: boolean;
  readonly rail: ReactNode;
  readonly rows: readonly SidebarRow[] | null;
  readonly sections: readonly SidebarSection[];
  readonly slackSidebar: SlackSidebarPrefs | null;
  readonly threads: SidebarThreads;
  readonly view: ChatView;
}) {
  const activeId = view.kind === "conversation" ? view.conversationId : null;
  const waiting = loading && connection === null;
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
  useShortcutCommand(
    "chat.jumpNewest",
    () => {
      if (newestId !== null) {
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
        <div className={SIDEBAR_PANEL} data-design="chat-sidebar">
          <div className="titlebar flex h-9 shrink-0 items-center justify-between gap-0.5 px-2">
            <WorkspaceTitle
              connection={connection}
              connections={connections}
              linking={linking}
              waiting={waiting}
            />
            <span className="flex w-14.5 shrink-0 items-center justify-end gap-0.5 [&>button]:text-ink-faint">
              {connection === null ? null : (
                <IconButton
                  aria-label="Search"
                  className="text-ink-faint"
                  look="mail"
                  nativeButton={false}
                  render={
                    <ChatLink
                      to={
                        view.kind === "search"
                          ? view
                          : { kind: "search", query: "", type: "all" }
                      }
                    />
                  }
                >
                  <SearchIcon />
                </IconButton>
              )}
              <SidebarToggle />
            </span>
          </div>
          {connection === null ? <SidebarPlaceholder /> : null}
          {connection === null ? null : (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              <ChatSidebarNav
                view={view}
                workspaceId={connection.workspace.id}
              />
              {rows === null ? null : (
                <SidebarSections
                  activeId={activeId}
                  groups={groups}
                  newestId={newestId}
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
  )
}
