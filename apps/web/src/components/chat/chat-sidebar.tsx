import type { SidebarRow, WorkspaceConnection } from "@avazal/schema/chat-api";
import { Button } from "@avazal/ui/components/button";
import { Sidebar } from "@avazal/ui/components/ui/sidebar";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@avazal/ui/components/ui/sidebar-menu";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  conversationTitle,
  sidebarSections,
  unreadTotal,
} from "@/chat/chat-directory";
import type { ChatView } from "@/chat/chat-view";
import { useSavedBackend } from "@/chat/saved-backend";
import { draftsQuery } from "@/chat/saved-queries";
import { useChatPreferences } from "@/chat/use-chat-preferences";
import { ChannelsAddMenu } from "@/components/chat/channels/channels-add-menu";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  ActivityIcon,
  BookmarkIcon,
  CommentIcon,
  PaperPlaneIcon,
  ThreadsIcon,
} from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { ChatSidebarRow } from "@/components/chat/chat-sidebar-row";
import { NewMessageNavRow } from "@/components/chat/new-message/new-message-nav-row";
import {
  FileOutlineIcon,
  HuddleIcon,
} from "@/components/chat/surfaces/surface-icons";
import { WorkspaceTitle } from "@/components/chat/workspace-title";
import { SearchIcon } from "@/components/mail/nav-icons";
import { SIDEBAR_ITEM } from "@/components/mail/sidebar-nav-item";
import { SidebarSlot } from "@/components/mail/sidebar-slot";
import { SIDEBAR_PANEL } from "@/components/shell/app-sidebar-style";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";

function NavTrailing({
  count,
  live,
  note,
}: {
  readonly count: number;
  readonly live: boolean;
  readonly note: string | undefined;
}) {
  if (note !== undefined) {
    return (
      <span className="shrink-0 font-normal text-2xs text-ink-subtle leading-3.5">
        {note}
      </span>
    );
  }
  if (live) {
    return (
      <SidebarSlot>
        <span className="size-1.5 rounded-full bg-presence" />
        <span className="sr-only">Live now</span>
      </SidebarSlot>
    );
  }
  return <SidebarSlot>{count > 0 ? count : null}</SidebarSlot>;
}

function NavRow({
  active,
  count,
  icon,
  label,
  live = false,
  note,
  to,
}: {
  readonly active: boolean;
  readonly count: number;
  readonly icon: ReactNode;
  readonly label: string;
  readonly live?: boolean;
  readonly note?: string;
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
        <NavTrailing count={count} live={live} note={note} />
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

function ConversationSections({
  activeId,
  channels,
  direct,
  directShown,
}: {
  readonly activeId: string | null;
  readonly channels: readonly SidebarRow[];
  readonly direct: readonly SidebarRow[];
  readonly directShown: boolean;
}) {
  return (
    <div className="flex flex-col px-2 pt-2.5 pb-4">
      <Section
        action={<ChannelsAddMenu />}
        activeId={activeId}
        label="Channels"
        rows={channels}
      />
      {directShown ? (
        <>
          <div className="h-3 shrink-0" />
          <Section activeId={activeId} label="Direct messages" rows={direct} />
        </>
      ) : null}
    </div>
  );
}

export function ChatSidebar({
  connection,
  connections,
  loading,
  rail,
  rows,
  view,
}: {
  readonly connection: WorkspaceConnection | null;
  readonly connections: readonly WorkspaceConnection[];
  readonly loading: boolean;
  readonly rail: ReactNode;
  readonly rows: readonly SidebarRow[] | null;
  readonly view: ChatView;
}) {
  const activeId = view.kind === "conversation" ? view.conversationId : null;
  const waiting = loading && connection === null;
  const { capabilities, members } = useChatDirectory();
  const { preferences } = useChatPreferences();
  const savedBackend = useSavedBackend();
  const drafts = useQuery(
    draftsQuery(connection?.workspace.id ?? null, savedBackend)
  );
  const sections = sidebarSections(rows ?? [], activeId, {
    hideMuted: preferences.hideMuted,
    sort: preferences.sort,
    title: (conversation) => conversationTitle(conversation, members),
  });
  return (
    <Sidebar className="p-0" collapsible="offcanvas" variant="inset">
      <div className="flex h-full">
        {rail}
        {
          <div className={SIDEBAR_PANEL} data-design="chat-sidebar">
            <div className="titlebar flex h-9 shrink-0 items-center justify-between px-2">
              <WorkspaceTitle
                connection={connection}
                connections={connections}
                waiting={waiting}
              />
              <span className="flex items-center gap-0.5 [&>button]:text-ink-faint">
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
                <SidebarToggle />
              </span>
            </div>
            {waiting ? null : (
              <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                <SidebarMenu className="gap-px px-2 pt-1.5 pb-2.5">
                  <NewMessageNavRow />
                  <NavRow
                    active={
                      view.kind === "activity" &&
                      !(preferences.dmsTab && view.tab === "dms")
                    }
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
                  <NavRow
                    active={view.kind === "drafts"}
                    count={drafts.data?.drafts.length ?? 0}
                    icon={<PaperPlaneIcon />}
                    label="Drafts & sent"
                    to={{ kind: "drafts", tab: "drafts" }}
                  />
                  <NavRow
                    active={view.kind === "files"}
                    count={0}
                    icon={<FileOutlineIcon />}
                    label="Files"
                    to={{ kind: "files" }}
                  />
                  {capabilities?.huddles ? (
                    <NavRow
                      active={view.kind === "huddles"}
                      count={0}
                      icon={<HuddleIcon />}
                      label="Huddles"
                      live={(rows ?? []).some(
                        (row) => row.conversation.huddle !== null
                      )}
                      to={{ kind: "huddles" }}
                    />
                  ) : null}
                  <NavRow
                    active={view.kind === "later"}
                    count={0}
                    icon={<BookmarkIcon />}
                    label="Later"
                    note="Only in Avazal"
                    to={{ kind: "later", state: "in_progress" }}
                  />
                  {preferences.dmsTab ? (
                    <NavRow
                      active={view.kind === "activity" && view.tab === "dms"}
                      count={0}
                      icon={<CommentIcon />}
                      label="Direct messages"
                      to={{ kind: "activity", tab: "dms" }}
                    />
                  ) : null}
                </SidebarMenu>
                <div className="mx-4 h-px shrink-0 bg-border-subtle" />
                {rows === null ? null : (
                  <ConversationSections
                    activeId={activeId}
                    channels={sections.channels}
                    direct={sections.direct}
                    directShown={!preferences.dmsTab}
                  />
                )}
              </div>
            )}
          </div>
        }
      </div>
    </Sidebar>
  );
}
