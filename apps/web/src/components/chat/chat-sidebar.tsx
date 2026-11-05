import type { SidebarRow, WorkspaceConnection } from "@avazal/schema/chat-api";
import type { SidebarSection } from "@avazal/schema/chat-sidebar-sections";
import type { SlackSidebarPrefs } from "@avazal/schema/chat-slack-sidebar";
import { Button } from "@avazal/ui/components/button";
import { Sidebar } from "@avazal/ui/components/ui/sidebar";
import type { ReactNode } from "react";
import type { ChatView } from "@/chat/chat-view";
import { ChatLink } from "@/components/chat/chat-link";
import { ChatSidebarNav } from "@/components/chat/chat-sidebar-nav";
import { SidebarNotice } from "@/components/chat/sidebar-notice";
import { SidebarPlaceholder } from "@/components/chat/sidebar-placeholder";
import { SidebarSections } from "@/components/chat/sidebar-sections";
import { useSidebarGroups } from "@/components/chat/use-sidebar-groups";
import { WorkspaceTitle } from "@/components/chat/workspace-title";
import { SearchIcon } from "@/components/mail/nav-icons";
import { SIDEBAR_PANEL } from "@/components/shell/app-sidebar-style";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";

export function ChatSidebar({
  connection,
  connections,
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
  readonly linking: boolean;
  readonly loading: boolean;
  readonly rail: ReactNode;
  readonly rows: readonly SidebarRow[] | null;
  readonly sections: readonly SidebarSection[];
  readonly slackSidebar: SlackSidebarPrefs | null;
  readonly view: ChatView;
}) {
  const activeId = view.kind === "conversation" ? view.conversationId : null;
  const waiting = loading && connection === null;
  const { groups, state, syncOf } = useSidebarGroups({
    activeId,
    connection,
    rows: rows ?? [],
    sections,
    slackSidebar,
  });
  return (
    <Sidebar className="p-0" collapsible="offcanvas" variant="inset">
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
                <Button
                  aria-label="Search"
                  className="text-ink-faint"
                  nativeButton={false}
                  render={
                    <ChatLink
                      to={
                        view.kind === "search"
                          ? view
                          : { kind: "search", query: "", type: "messages" }
                      }
                    />
                  }
                  size="mail-icon"
                  variant="ghost"
                >
                  <SearchIcon />
                </Button>
              )}
              <SidebarToggle />
            </span>
          </div>
          {connection === null ? <SidebarPlaceholder /> : null}
          {connection === null || state === null ? null : (
            <SidebarNotice
              connection={connection}
              rows={rows ?? []}
              state={state}
            />
          )}
          {connection === null ? null : (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              <ChatSidebarNav
                rows={rows ?? []}
                view={view}
                workspaceId={connection.workspace.id}
              />
              {rows === null ? null : (
                <SidebarSections
                  activeId={activeId}
                  groups={groups}
                  syncOf={syncOf}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </Sidebar>
  );
}
