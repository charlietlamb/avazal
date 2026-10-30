import type { Conversation } from "@avazal/schema/chat";
import type { SidebarRow } from "@avazal/schema/chat-api";
import { ExternalId } from "@avazal/schema/chat-ids";
import { EmptyState } from "@avazal/ui/components/empty-state";
import type { ReactNode } from "react";
import type { ChatData } from "@/chat/chat-data";
import type { ChatView, ShownActivityTab } from "@/chat/chat-view";
import { placeholderActivity, placeholderThread } from "@/chat/placeholders";
import { workspaceState } from "@/chat/workspace-state";
import { ActivityScreen } from "@/components/chat/activity-screen";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ConversationHeaderSkeleton } from "@/components/chat/conversation-header-skeleton";
import { ConversationScreen } from "@/components/chat/conversation-screen";
import { DirectoryScreen } from "@/components/chat/directory/directory-screen";
import { DisconnectedCard } from "@/components/chat/disconnected-card";
import { DraftsSentScreen } from "@/components/chat/drafts/drafts-sent-screen";
import { HuddlesScreen } from "@/components/chat/huddles/huddles-screen";
import { LaterScreen } from "@/components/chat/later/later-screen";
import { SearchScreen } from "@/components/chat/search/search-screen";
import { SyncCard } from "@/components/chat/sync-card";
import { ThreadsScreen } from "@/components/chat/threads-screen";

const EMPTY_THREADS = { threads: [], conversations: [] } as const;

function Centered({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 items-start justify-center overflow-y-auto p-6 pt-12">
      {children}
    </div>
  );
}

function ConversationView({
  conversation,
  data,
  threadId,
}: {
  readonly conversation: Conversation;
  readonly data: ChatData;
  readonly threadId: string | null;
}) {
  const { now } = useChatDirectory();
  const page = data.messages.data;
  const loading = page === null;
  return (
    <ConversationScreen
      content={{
        backfilling: page?.backfilling ?? false,
        historyCut: page?.historyCut ?? false,
        hasOlder: page?.hasOlder ?? false,
        loading: loading && data.messages.loading,
        failure: data.messages.failure ?? null,
        memberCount: data.detail?.memberCount ?? null,
        messages: page?.messages ?? [],
        older: data.older,
        readCursor: page?.readCursor ?? null,
      }}
      conversation={page?.conversation ?? conversation}
      thread={
        threadId === null
          ? null
          : {
              loading: data.thread.loading,
              importing: data.threadImporting,
              failure: data.thread.failure ?? null,
              page:
                data.thread.data ??
                placeholderThread(conversation, now, ExternalId.make(threadId)),
            }
      }
    />
  );
}

export function ChatMain({
  conversation,
  data,
  view,
}: {
  readonly conversation: Conversation | null;
  readonly data: ChatData;
  readonly view: ChatView;
}) {
  const connection = data.connection.data;
  const rows = data.sidebar.data?.rows ?? [];
  switch (view.kind) {
    case "conversation":
      if (conversation === null) {
        return data.messages.missing || !data.sidebar.loading ? (
          <Centered>
            <EmptyState variant="pane">
              <EmptyState.Title>Conversation not found</EmptyState.Title>
              <EmptyState.Description>
                It may have been archived, or you're no longer a member.
              </EmptyState.Description>
            </EmptyState>
          </Centered>
        ) : (
          <ConversationHeaderSkeleton />
        );
      }
      return (
        <ConversationView
          conversation={conversation}
          data={data}
          threadId={view.threadId}
        />
      );
    case "directory":
      return <DirectoryScreen tab={view.tab} />;
    case "search":
      return <SearchScreen query={view.query} type={view.type} />;
    case "drafts":
      return <DraftsSentScreen tab={view.tab} />;
    case "later":
      return <LaterScreen state={view.state} />;
    case "huddles":
      return <HuddlesScreen />;
    case "threads":
      return (
        <ThreadsScreen
          failure={data.threads.failure}
          loading={data.threads.data === null}
          page={data.threads.data ?? EMPTY_THREADS}
        />
      );
    default: {
      const state = connection === null ? null : workspaceState(connection);
      if (connection !== null && state === "disconnected") {
        return <DisconnectedCard connection={connection} />;
      }
      if (
        connection !== null &&
        (state === "connecting" || state === "syncing")
      ) {
        return <SyncCard connection={connection} rows={rows} />;
      }
      return <ActivityScreenFor data={data} rows={rows} tab={view.tab} />;
    }
  }
}

function ActivityScreenFor({
  data,
  rows,
  tab,
}: {
  readonly data: ChatData;
  readonly rows: readonly SidebarRow[];
  readonly tab: ShownActivityTab;
}) {
  const { now } = useChatDirectory();
  return (
    <ActivityScreen
      counts={data.activityCounts}
      failure={data.activity.failure}
      loading={data.activity.data === null}
      page={data.activity.data ?? placeholderActivity(now)}
      rows={rows}
      tab={tab}
    />
  );
}
