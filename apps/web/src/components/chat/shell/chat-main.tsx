import type { Conversation } from "@avazal/schema/chat/chat";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { QuestionIcon } from "@phosphor-icons/react";
import { requestedOpen } from "@/chat/activity/activity-open";
import type { ChatData } from "@/chat/data/chat-data";
import type { ChatView } from "@/chat/view/chat-view";
import { workspaceState } from "@/chat/workspace/workspace-state";
import { ActivityScreen } from "@/components/chat/activity/activity-screen";
import { Centered } from "@/components/chat/centered";
import { DisconnectedCard } from "@/components/chat/connect/disconnected-card";
import { SyncCard } from "@/components/chat/connect/sync-card";
import { ConversationHeaderSkeleton } from "@/components/chat/conversation/conversation-header-skeleton";
import { ConversationView } from "@/components/chat/conversation/conversation-view";
import { DirectoryScreen } from "@/components/chat/directory/directory-screen";
import { DraftsSentScreen } from "@/components/chat/drafts/drafts-sent-screen";
import { HuddlesScreen } from "@/components/chat/huddles/huddles-screen";
import { LaterScreen } from "@/components/chat/later/later-screen";
import { OwedScreen } from "@/components/chat/owed/owed-screen";
import { useShownView } from "@/components/chat/owed/use-shown-view";
import { SearchScreen } from "@/components/chat/search/search-screen";

export function ChatMain({
  conversation,
  data,
  view: requested,
}: {
  readonly conversation: Conversation | null;
  readonly data: ChatData;
  readonly view: ChatView;
}) {
  const view = useShownView(requested);
  const connection = data.connection.data;
  const rows = data.sidebar.data?.rows ?? [];
  switch (view.kind) {
    case "conversation":
      if (conversation === null) {
        return data.messages.missing || !data.sidebar.loading ? (
          <Centered>
            <EmptyState variant="pane">
              <EmptyState.Art tone="missing">
                <QuestionIcon weight="bold" />
              </EmptyState.Art>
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
      return <SearchScreen view={view} />;
    case "drafts":
      return <DraftsSentScreen tab={view.tab} />;
    case "owed":
      return <OwedScreen />;
    case "later":
      return <LaterScreen state={view.state} />;
    case "huddles":
      return <HuddlesScreen />;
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
      return (
        <ActivityScreen
          data={data}
          requested={requestedOpen(view)}
          rows={rows}
          tab={view.tab}
        />
      );
    }
  }
}
