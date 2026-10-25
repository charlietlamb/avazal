import type { SidebarRow, WorkspaceConnection } from "@avazal/schema/chat-api";
import { Button } from "@avazal/ui/components/button";
import { Sidebar } from "@avazal/ui/components/ui/sidebar";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@avazal/ui/components/ui/sidebar-menu";
import type { ReactNode } from "react";
import { sidebarSections, unreadTotal } from "@/chat/chat-directory";
import type { ChatView } from "@/chat/chat-view";
import { ChannelsAddMenu } from "@/components/chat/channels/channels-add-menu";
import { ActivityIcon, ThreadsIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { ChatSidebarRow } from "@/components/chat/chat-sidebar-row";
import { NewMessageNavRow } from "@/components/chat/new-message/new-message-nav-row";
import { WorkspaceMenu } from "@/components/chat/workspace-menu";
import { SearchIcon } from "@/components/mail/nav-icons";
import { SIDEBAR_ITEM } from "@/components/mail/sidebar-nav-item";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";

function NavRow({
  active,
  count,
  icon,
  label,
  to,
}: {
  readonly active: boolean;
  readonly count: number;
  readonly icon: ReactNode;
  readonly label: string;
  readonly to: ChatView;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        className={SIDEBAR_ITEM}
        isActive={active}
        render={<ChatLink to={to} />}
      >
        <span className="flex w-3.5 shrink-0 justify-center">{icon}</span>
        <span className="flex-1 truncate">{label}</span>
        <span className="font-normal text-2xs text-ink-faint tabular-nums leading-3.5">
          {count > 0 ? count : ""}
        </span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

function Section({
  action,
  activeId,
  label,
  rows,
}: {
  readonly action?: ReactNode;
  readonly activeId: string | null;
  readonly label: string;
  readonly rows: readonly SidebarRow[];
}) {
  return (
    <>
      <div className="group/section flex h-7 shrink-0 items-center justify-between pr-1 pl-2">
        <h3 className="font-medium text-ink-faint text-xs">{label}</h3>
        {action}
      </div>
      <SidebarMenu className="gap-px">
        {rows.map((row) => (
          <ChatSidebarRow
            active={row.conversation.id === activeId}
            key={row.conversation.id}
            row={row}
          />
        ))}
      </SidebarMenu>
    </>
  );
}

export function ChatSidebar({
  connection,
  connections,
  rail,
  rows,
  view,
}: {
  readonly connection: WorkspaceConnection | null;
  readonly connections: readonly WorkspaceConnection[];
  readonly rail: ReactNode;
  readonly rows: readonly SidebarRow[] | null;
  readonly view: ChatView;
}) {
  const activeId = view.kind === "conversation" ? view.conversationId : null;
  const sections = sidebarSections(rows ?? [], activeId);
  return (
    <Sidebar className="p-0" collapsible="offcanvas" variant="inset">
      <div className="flex h-full">
        {rail}
        {connection === null ? null : (
          <div
            className="flex min-w-0 flex-1 flex-col border-border-subtle border-l pt-2"
            data-design="chat-sidebar"
          >
            <div className="flex h-9 shrink-0 items-center justify-between px-2">
              <WorkspaceMenu
                connection={connection}
                connections={connections}
              />
              <span className="flex items-center gap-0.5">
                <Button
                  aria-label="Search"
                  className="text-icon"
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
                <SidebarToggle />
              </span>
            </div>
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              <SidebarMenu className="gap-px px-2 pt-1.5 pb-2.5">
                <NewMessageNavRow />
                <NavRow
                  active={view.kind === "activity"}
                  count={unreadTotal(rows ?? [])}
                  icon={<ActivityIcon />}
                  label="Activity"
                  to={{ kind: "activity", tab: "all" }}
                />
                <NavRow
                  active={view.kind === "threads"}
                  count={0}
                  icon={<ThreadsIcon />}
                  label="Threads"
                  to={{ kind: "threads" }}
                />
              </SidebarMenu>
              <div className="mx-4 h-px shrink-0 bg-border-subtle" />
              <div className="flex flex-col px-2 pt-2.5 pb-4">
                <Section
                  action={<ChannelsAddMenu />}
                  activeId={activeId}
                  label="Channels"
                  rows={sections.channels}
                />
                <div className="h-3 shrink-0" />
                <Section
                  activeId={activeId}
                  label="Direct messages"
                  rows={sections.direct}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </Sidebar>
  );
}
