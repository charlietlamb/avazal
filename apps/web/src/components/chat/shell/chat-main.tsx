import type { Conversation } from "@avazal/schema/chat/chat";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import type { ChatData } from "@/chat/data/chat-data";
import type { ChatView } from "@/chat/view/chat-view";
import { workspaceState } from "@/chat/workspace/workspace-state";
import { ActivityScreenFor } from "@/components/chat/activity/activity-screen-for";
import { UnreadScreen } from "@/components/chat/activity/unread/unread-screen";
import { Centered } from "@/components/chat/centered";
import { DisconnectedCard } from "@/components/chat/connect/disconnected-card";
import { SyncCard } from "@/components/chat/connect/sync-card";
import { ConversationHeaderSkeleton } from "@/components/chat/conversation/conversation-header-skeleton";
import { ConversationView } from "@/components/chat/conversation/conversation-view";
import { DirectoryScreen } from "@/components/chat/directory/directory-screen";
import { DraftsSentScreen } from "@/components/chat/drafts/drafts-sent-screen";
import { HuddlesScreen } from "@/components/chat/huddles/huddles-screen";
import { LaterScreen } from "@/components/chat/later/later-screen";
import { SearchScreen } from "@/components/chat/search/search-screen";
import { ThreadsScreen } from "@/components/chat/threads/threads-screen";

const EMPTY_THREADS = { threads: [], conversations: [] } as const;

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
      if (view.tab === "unread") {
        return (
          <UnreadScreen
            counts={data.activityCounts}
            data={data}
            requested={view.conversationId}
            rows={rows}
          />
        );
      }
      return <ActivityScreenFor data={data} rows={rows} tab={view.tab} />;
    }
  }
}
