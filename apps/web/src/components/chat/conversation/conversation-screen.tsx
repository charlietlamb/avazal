import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { Conversation, ReadCursor } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { useSearch } from "@tanstack/react-router";
import type { LoadFailure } from "@/chat/data/chat-data";
import { useConversationMembers } from "@/chat/directory/conversation-members";
import { authorsOf } from "@/chat/messages/conversation-content";
import type { OlderMessages } from "@/chat/messages/history/use-older-messages";
import { conversationPanel } from "@/chat/search/chat-search-patches";
import {
  sidePaneItem,
  type TaskItem,
  taskItemOf,
} from "@/chat/surfaces/task-item";
import { BackToTodo } from "@/components/chat/back-to-todo";
import { CONVERSATION_HEADER } from "@/components/chat/conversation/conversation-header";
import { ConversationStream } from "@/components/chat/conversation/conversation-stream";
import { ConversationBarTabs } from "@/components/chat/conversation-bar/conversation-bar-tabs";
import { useChatKeymap } from "@/components/chat/shell/use-chat-keymap";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { ConversationBookmarksStrip } from "@/components/chat/tabs/conversation/conversation-bookmarks-strip";
import { ConversationTabSwitcher } from "@/components/chat/tabs/conversation/conversation-tab-switcher";
import { ConversationTabsBar } from "@/components/chat/tabs/conversation/conversation-tabs-bar";
import { useConversationTabKeys } from "@/components/chat/tabs/conversation/use-conversation-tab-keys";
import {
  TabActionsSlot,
  useTabActionsStore,
} from "@/components/chat/tabs/tab-actions-slot";
import { ThreadPane } from "@/components/chat/threads/thread-pane";
import { commentsPaneOf } from "@/documents/canvas/comments/comments-pane-search";
import {
  CanvasCommentsSplit,
  ConversationPanelView,
  TaskItemPage,
  TaskItemPane,
  usePreloadPanes,
} from "@/panes/lazy-panes";
import {
  PaneBarPartContext,
  useInPaneCard,
  usePaneId,
} from "@/panes/pane-context";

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
  readonly rootReady: boolean;
  readonly unread: boolean;
}

const canMarkRead = (
  messageId: string | undefined,
  loading: boolean,
  panel: string
) => !(messageId || loading) && panel === "messages";

const soloItemOf = (
  search: Parameters<typeof taskItemOf>[0] & { readonly full?: true },
  inPane: boolean,
  itemPane: TaskItem | null
) => {
  if (inPane) {
    return itemPane;
  }
  return search.full === true ? taskItemOf(search) : null;
};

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
  const tabActions = useTabActionsStore();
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
  useConversationTabKeys(conversation, panel);
  usePreloadPanes();
  const threadPane =
    thread === null ? null : (
      <ThreadPane content={thread} conversation={conversation} />
    );
  /* Paper MP8: a split pane opened on a thread shows the thread alone. */
  if (inPane && threadPane !== null) {
    return threadPane;
  }
  if (inPane && panel.kind === "canvas" && commentsPaneOf(search) !== null) {
    return (
      <CanvasCommentsSplit conversation={conversation} fileId={panel.fileId} />
    );
  }
  /* Paper 05: likewise a split pane opened on a list item; R3 B1: a full page. */
  const soloItem = soloItemOf(search, inPane, itemPane);
  if (soloItem !== null) {
    const Surface = inPane ? TaskItemPane : TaskItemPage;
    return (
      <Surface
        conversation={conversation}
        item={soloItem}
        key={soloItem.fileId}
      />
    );
  }
  const besideThread = itemPane === null && threadPane !== null;
  return (
    <SidePane.Layout
      pane={
        itemPane === null ? (
          besideThread && (
            <PaneBarPartContext value="aside">{threadPane}</PaneBarPartContext>
          )
        ) : (
          <TaskItemPane
            conversation={conversation}
            item={itemPane}
            key={itemPane.fileId}
          />
        )
      }
    >
      <section
        className="relative flex min-h-0 min-w-0 flex-1 flex-col"
        data-chat-dropzone=""
      >
        <WithMembers members={listed}>
          <PaneBarPartContext value={besideThread ? "lead" : "full"}>
            <ConversationBarTabs
              value={
                inCard
                  ? {
                      actions: tabActions.set,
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
          </PaneBarPartContext>
        </WithMembers>
        {inCard ? (
          <ConversationBookmarksStrip
            conversation={conversation}
            panel={panel}
          />
        ) : (
          <ConversationTabsBar
            conversation={conversation}
            onActions={tabActions.set}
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
