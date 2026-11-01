import type { SidebarRow, WorkspaceConnection } from "@avazal/schema/chat-api";
import { Button } from "@avazal/ui/components/button";
import { Sidebar } from "@avazal/ui/components/ui/sidebar";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar-menu";
import { type ReactNode, useEffect } from "react";
import { conversationTitle, sidebarSections } from "@/chat/chat-directory";
import type { ChatView } from "@/chat/chat-view";
import { prefetchSlackEmail, signInToSlack } from "@/chat/slack-sign-in";
import { useChatPreferences } from "@/chat/use-chat-preferences";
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
import { SidebarPlaceholder } from "@/components/chat/sidebar-placeholder";
import { SidebarSyncStrip } from "@/components/chat/sidebar-sync-strip";
import { WorkspaceTitle } from "@/components/chat/workspace-title";
import { SearchIcon } from "@/components/mail/nav-icons";
import { SIDEBAR_PANEL } from "@/components/shell/app-sidebar-style";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";

function Section({
  action,
  activeId,
  label,
  rows,
  syncOf,
}: {
  readonly action?: ReactNode;
  readonly activeId: string | null;
  readonly label: string;
  readonly rows: readonly SidebarRow[];
  readonly syncOf: (row: SidebarRow) => RowSync;
}) {
  return (
    <>
      <div className="group/section flex h-8 shrink-0 items-center justify-between pr-1 pl-2">
        <h3 className="font-medium text-ink-faint text-xs">{label}</h3>
        {action}
      </div>
      <SidebarMenu className="gap-px">
        {rows.map((row) => (
          <ChatSidebarRow
            active={row.conversation.id === activeId}
            key={row.conversation.id}
            row={row}
            sync={syncOf(row)}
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
  syncOf,
}: {
  readonly activeId: string | null;
  readonly channels: readonly SidebarRow[];
  readonly direct: readonly SidebarRow[];
  readonly directShown: boolean;
  readonly syncOf: (row: SidebarRow) => RowSync;
}) {
  return (
    <div className="flex flex-col px-2 pt-2.5 pb-4">
      <Section
        action={<CreateChannelButton />}
        activeId={activeId}
        label="Channels"
        rows={channels}
        syncOf={syncOf}
      />
      {directShown ? (
        <>
          <div className="h-4.5 shrink-0" />
          <Section
            activeId={activeId}
            label="Direct messages"
            rows={direct}
            syncOf={syncOf}
          />
        </>
      ) : null}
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

const SESSION_NOTICE = {
  signed_out: {
    title: "Sign in to Slack",
    body: "Brings in your history and followed threads.",
  },
  account_mismatch: {
    title: "Different Slack account",
    body: "Sign in as the account you connected to keep importing.",
  },
} as const;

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
    if (needsSignIn) {
      prefetchSlackEmail(connection).catch(() => undefined);
    }
  }, [needsSignIn, connection]);
  if (state === "disconnected") {
    return <SidebarDisconnectedCard provider={connection.workspace.provider} />;
  }
  if (needsSignIn) {
    return (
      <SidebarDisconnectedCard
        action={{
          label: "Sign in to Slack",
          pendingLabel: "Signing in…",
          run: () => signInToSlack(connection, session === "account_mismatch"),
        }}
        provider={connection.workspace.provider}
        {...SESSION_NOTICE[session]}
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
      <SidebarSyncStrip
        count={historyCount(connection)}
        label="Importing history"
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
  view,
}: {
  readonly connection: WorkspaceConnection | null;
  readonly connections: readonly WorkspaceConnection[];
  readonly linking: boolean;
  readonly loading: boolean;
  readonly rail: ReactNode;
  readonly rows: readonly SidebarRow[] | null;
  readonly view: ChatView;
}) {
  const activeId = view.kind === "conversation" ? view.conversationId : null;
  const waiting = loading && connection === null;
  const state = connection === null ? null : workspaceState(connection);
  const { members } = useChatDirectory();
  const { preferences } = useChatPreferences();
  const sections = sidebarSections(rows ?? [], activeId, {
    hideMuted: preferences.hideMuted,
    sort: preferences.sort,
    title: (conversation) => conversationTitle(conversation, members),
  });
  const syncOf = syncOfRows(state, [...sections.channels, ...sections.direct]);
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
                  channels={sections.channels}
                  direct={sections.direct}
                  directShown={!preferences.dmsTab}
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
