import type { SidebarRow, WorkspaceConnection } from "@avazal/schema/chat-api";
import type { SidebarSection } from "@avazal/schema/chat-sidebar-sections";
import { Button } from "@avazal/ui/components/button";
import { Sidebar } from "@avazal/ui/components/ui/sidebar";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar-menu";
import { CaretRightIcon } from "@phosphor-icons/react";
import { type ReactNode, useEffect } from "react";
import { conversationTitle } from "@/chat/chat-directory";
import type { ChatView } from "@/chat/chat-view";
import { type SidebarGroup, sidebarGroups } from "@/chat/sidebar-groups";
import { prepareSlackSignIn, signInToSlack } from "@/chat/slack-sign-in";
import { useChatPreferences } from "@/chat/use-chat-preferences";
import { useSidebarEdit } from "@/chat/use-sidebar-sections";
import { useSlackSession } from "@/chat/use-slack-session";
import {
  historyCount,
  isUnsynced,
  type RowSync,
  recentCount,
  type WorkspaceState,
  workspaceState,
} from "@/chat/workspace-state";
import { CreateChannelButton } from "@/components/chat/channels/create-channel-button";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { ChatSidebarNav } from "@/components/chat/chat-sidebar-nav";
import { ChatSidebarRow } from "@/components/chat/chat-sidebar-row";
import { SidebarDisconnectedCard } from "@/components/chat/sidebar-disconnected-card";
import {
  FullSyncCard,
  FullSyncProgress,
} from "@/components/chat/sidebar-full-sync";
import { SidebarPlaceholder } from "@/components/chat/sidebar-placeholder";
import { SidebarSectionMenu } from "@/components/chat/sidebar-section-menu";
import { SidebarSyncStrip } from "@/components/chat/sidebar-sync-strip";
import { WorkspaceTitle } from "@/components/chat/workspace-title";
import { SearchIcon } from "@/components/mail/nav-icons";
import { SIDEBAR_PANEL } from "@/components/shell/app-sidebar-style";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";

function SectionToggle({ group }: { readonly group: SidebarGroup }) {
  const edit = useSidebarEdit();
  return (
    <h3 className="font-medium text-ink-faint text-xs">
      <button
        aria-expanded={!group.collapsed}
        className="flex items-center gap-1 rounded-sm outline-none hover:text-ink-muted focus-visible:text-ink-muted"
        onClick={() =>
          edit.mutate({
            _tag: "Collapse",
            sectionId: group.section.id,
            collapsed: !group.collapsed,
          })
        }
        type="button"
      >
        {group.label}
        {group.collapsed ? (
          <CaretRightIcon
            aria-hidden="true"
            className="size-2.5"
            weight="bold"
          />
        ) : null}
      </button>
    </h3>
  );
}

function Section({
  action,
  activeId,
  group,
  syncOf,
}: {
  readonly action?: ReactNode;
  readonly activeId: string | null;
  readonly group: SidebarGroup;
  readonly syncOf: (row: SidebarRow) => RowSync;
}) {
  return (
    <div className="flex flex-col">
      <div className="group/section flex h-8 shrink-0 items-center justify-between pr-1 pl-2">
        <SidebarSectionMenu group={group}>
          <SectionToggle group={group} />
        </SidebarSectionMenu>
        {action}
      </div>
      <SidebarMenu className="gap-px">
        {group.rows.map((row) => (
          <ChatSidebarRow
            active={row.conversation.id === activeId}
            key={row.conversation.id}
            row={row}
            sync={syncOf(row)}
          />
        ))}
      </SidebarMenu>
    </div>
  );
}

function ConversationSections({
  activeId,
  groups,
  syncOf,
}: {
  readonly activeId: string | null;
  readonly groups: readonly SidebarGroup[];
  readonly syncOf: (row: SidebarRow) => RowSync;
}) {
  return (
    <div className="flex flex-col gap-4.5 px-2 pt-2.5 pb-4">
      {groups.map((group) => (
        <Section
          action={
            group.section.type === "channels" ? <CreateChannelButton /> : null
          }
          activeId={activeId}
          group={group}
          key={group.section.id}
          syncOf={syncOf}
        />
      ))}
    </div>
  );
}

const READY = (): RowSync => "ready";

const syncOfRows = (
  state: WorkspaceState | null,
  ordered: readonly SidebarRow[]
): ((row: SidebarRow) => RowSync) => {
  if (state !== "connecting" && state !== "syncing") {
    return READY;
  }
  const activeId = ordered.find(isUnsynced)?.conversation.id;
  return (row) => {
    if (!isUnsynced(row)) {
      return "ready";
    }
    return row.conversation.id === activeId ? "active" : "waiting";
  };
};

function SidebarNotice({
  connection,
  rows,
  state,
}: {
  readonly connection: WorkspaceConnection;
  readonly rows: readonly SidebarRow[];
  readonly state: WorkspaceState;
}) {
  const session = useSlackSession(connection.workspace.id);
  const needsSignIn =
    session === "signed_out" || session === "account_mismatch";
  useEffect(() => {
    if (session === "signed_out") {
      prepareSlackSignIn(connection);
    }
  }, [session, connection]);
  if (state === "disconnected") {
    return <SidebarDisconnectedCard provider={connection.workspace.provider} />;
  }
  if (needsSignIn) {
    return (
      <FullSyncCard
        reason={session}
        signIn={() => signInToSlack(connection, session === "account_mismatch")}
      />
    );
  }
  if (state === "connecting" || state === "syncing") {
    return (
      <SidebarSyncStrip
        count={recentCount(connection, rows)}
        label="Loading recent messages"
      />
    );
  }
  if (state === "importing") {
    return (
      <FullSyncProgress
        count={historyCount(connection)}
        fullSync={session === "ok"}
      />
    );
  }
  return null;
}

export function ChatSidebar({
  connection,
  connections,
  linking,
  loading,
  rail,
  rows,
  sections,
  view,
}: {
  readonly connection: WorkspaceConnection | null;
  readonly connections: readonly WorkspaceConnection[];
  readonly linking: boolean;
  readonly loading: boolean;
  readonly rail: ReactNode;
  readonly rows: readonly SidebarRow[] | null;
  readonly sections: readonly SidebarSection[];
  readonly view: ChatView;
}) {
  const activeId = view.kind === "conversation" ? view.conversationId : null;
  const waiting = loading && connection === null;
  const state = connection === null ? null : workspaceState(connection);
  const { members } = useChatDirectory();
  const { preferences } = useChatPreferences();
  const groups = sidebarGroups(sections, rows ?? [], activeId, {
    hideMuted: preferences.hideMuted,
    now: Date.now(),
    show: preferences.sidebarShow,
    sort: preferences.sort,
    title: (conversation) => conversationTitle(conversation, members),
  }).filter(
    (group) => !(preferences.dmsTab && group.section.type === "direct_messages")
  );
  const syncOf = syncOfRows(
    state,
    groups.flatMap((group) => group.rows)
  );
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
                <ConversationSections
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
