import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { Conversation, ReadCursor } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { useSearch } from "@tanstack/react-router";
import { useState } from "react";
import type { LoadFailure } from "@/chat/data/chat-data";
import { useConversationMembers } from "@/chat/directory/conversation-members";
import { authorsOf } from "@/chat/messages/conversation-content";
import type { OlderMessages } from "@/chat/messages/history/use-older-messages";
import { conversationPanel } from "@/chat/search/chat-search-patches";
import {
  sidePaneItem,
  taskItemOf,
  taskItemParam,
} from "@/chat/surfaces/task-item";
import { BackToTodo } from "@/components/chat/back-to-todo";
import { CONVERSATION_HEADER } from "@/components/chat/conversation/conversation-header";
import { ConversationStream } from "@/components/chat/conversation/conversation-stream";
import { ConversationBarTabs } from "@/components/chat/conversation-bar/conversation-bar-tabs";
import { useChatKeymap } from "@/components/chat/shell/use-chat-keymap";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { ConversationBookmarks } from "@/components/chat/tabs/conversation/conversation-bookmarks";
import { ConversationPanelView } from "@/components/chat/tabs/conversation/conversation-panel-view";
import { ConversationTabSwitcher } from "@/components/chat/tabs/conversation/conversation-tab-switcher";
import { ConversationTabsBar } from "@/components/chat/tabs/conversation/conversation-tabs-bar";
import { TabActionsSlot } from "@/components/chat/tabs/tab-actions-slot";
import { ThreadPane } from "@/components/chat/threads/thread-pane";
import { TaskItemPane } from "@/components/tasks/pane/task-item-pane";
import { useInPaneCard, usePaneId } from "@/panes/pane-context";

export interface ConversationContent {
  readonly backfilling: boolean;
  readonly failure?: LoadFailure | null;
  readonly hasOlder: boolean;
  readonly historyCut: boolean;
  readonly loading: boolean;
  readonly memberCount: number | null;
  readonly messages: readonly ChatMessage[];
  readonly older: OlderMessages;
  readonly readCursor: ReadCursor | null;
}

export interface ThreadContent {
  readonly failure?: LoadFailure | null;
  readonly importing?: boolean;
  readonly loading: boolean;
  readonly page: ThreadPage;
}

const canMarkRead = (
  messageId: string | undefined,
  loading: boolean,
  panel: string
) => !(messageId || loading) && panel === "messages";

export function ConversationScreen({
  content,
  conversation,
  thread,
}: {
  readonly content: ConversationContent;
  readonly conversation: Conversation;
  readonly thread: ThreadContent | null;
}) {
  const authors = authorsOf(content.messages);
  const { faces, listed, peopleCount } = useConversationMembers(
    conversation,
    authors
  );
  const [tabActions, setTabActions] = useState<HTMLElement | null>(null);
  const search = useSearch({ strict: false });
  const panel = conversationPanel(search);
  const itemPane = sidePaneItem(taskItemOf(search), panel);
  const messageId = search.message;
  const Header = CONVERSATION_HEADER[conversation.kind];
  const inPane = usePaneId() !== null;
  const inCard = useInPaneCard();
  useChatKeymap({
    conversation,
    messages: content.messages,
    threadOpen: thread !== null,
    threadRoot: thread === null || thread.loading ? null : thread.page.root,
  });
  const threadPane =
    thread === null ? null : (
      <ThreadPane
        conversation={conversation}
        failure={thread.failure}
        importing={thread.importing ?? false}
        loading={thread.loading}
        thread={thread.page}
      />
    );
  /* Paper MP8: a split pane opened on a thread shows the thread alone. */
  if (inPane && threadPane !== null) {
    return threadPane;
  }
  return (
    <SidePane.Layout
      pane={
        itemPane === null ? (
          threadPane
        ) : (
          <TaskItemPane
            conversation={conversation}
            item={itemPane}
            key={taskItemParam(itemPane)}
          />
        )
      }
    >
      <section
        className="relative flex min-h-0 min-w-0 flex-1 flex-col"
        data-chat-dropzone=""
      >
        <WithMembers members={listed}>
          <ConversationBarTabs
            value={
              inCard
                ? {
                    actions: setTabActions,
                    switcher: (
                      <ConversationTabSwitcher
                        conversation={conversation}
                        panel={panel}
                      />
                    ),
                  }
                : null
            }
          >
            <Header
              conversation={conversation}
              memberCount={peopleCount ?? content.memberCount}
              memberIds={faces}
            />
          </ConversationBarTabs>
        </WithMembers>
        {inCard ? (
          <ConversationBookmarks conversation={conversation} panel={panel} />
        ) : (
          <ConversationTabsBar
            conversation={conversation}
            onActions={setTabActions}
            panel={panel}
          />
        )}
        {panel.kind === "messages" ? (
          <>
            <TabActionsSlot value={tabActions}>
              <BackToTodo conversationId={conversation.id} />
            </TabActionsSlot>
            <ConversationStream
              authors={authors}
              autoRead={canMarkRead(messageId, content.loading, panel.kind)}
              content={content}
              conversation={conversation}
              messageKeys
              targetMessage={search.thread ?? messageId}
            />
          </>
        ) : (
          <TabActionsSlot value={tabActions}>
            <ConversationPanelView conversation={conversation} panel={panel} />
          </TabActionsSlot>
        )}
      </section>
    </SidePane.Layout>
  );
}
