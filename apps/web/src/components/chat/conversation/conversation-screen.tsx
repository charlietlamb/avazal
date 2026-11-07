import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { Conversation, ReadCursor } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { externalOrg, orgsById } from "@/chat/channels/channel-admin";
import { usePendingMessages } from "@/chat/composer/outbox/use-pending-messages";
import type { LoadFailure } from "@/chat/data/chat-data";
import { conversationTitle } from "@/chat/directory/chat-directory";
import { useConversationMembers } from "@/chat/directory/conversation-members";
import type { OlderMessages } from "@/chat/messages/history/use-older-messages";
import { isOwnMessage } from "@/chat/messages/own-message";
import { streamItems, withoutOpenDay } from "@/chat/messages/stream-items";
import { useTypingClearsOnMessage } from "@/chat/realtime/use-realtime";
import { conversationPanel } from "@/chat/search/chat-search-patches";
import {
  sidePaneItem,
  taskItemOf,
  taskItemParam,
} from "@/chat/surfaces/task-item";
import { BackToTodo } from "@/components/chat/back-to-todo";
import { ChannelComposer } from "@/components/chat/composer/variants/channel-composer";
import { ComposerSlot } from "@/components/chat/composer-slot";
import { CONVERSATION_HEADER } from "@/components/chat/conversation/conversation-header";
import { ConversationIntro } from "@/components/chat/conversation/conversation-intro";
import { useMessageActions } from "@/components/chat/message/message-actions-context";
import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/shell/chat-context";
import { useChatKeymap } from "@/components/chat/shell/use-chat-keymap";
import { HistoryLimitLine } from "@/components/chat/stream/lines/history-limit-line";
import { LinkedHistoryNotice } from "@/components/chat/stream/lines/linked-history-notice";
import { MessageStream } from "@/components/chat/stream/message-stream";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { ConversationPanelView } from "@/components/chat/tabs/conversation/conversation-panel-view";
import { ConversationTabsBar } from "@/components/chat/tabs/conversation/conversation-tabs-bar";
import { TabActionsSlot } from "@/components/chat/tabs/tab-actions-slot";
import { ThreadPane } from "@/components/chat/threads/thread-pane";
import { InlineError } from "@/components/errors/inline-error";
import { TaskItemPane } from "@/components/tasks/pane/task-item-pane";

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

const authorsOf = (messages: readonly ChatMessage[]): readonly ExternalId[] => [
  ...new Set(
    messages.flatMap((message) =>
      message.author._tag === "Member" ? [message.author.memberId] : []
    )
  ),
];

const placeholderFor = (
  conversation: Conversation,
  title: string,
  org: string | null
) => {
  if (conversation.kind === "self") {
    return "Jot something down";
  }
  if (conversation.dmMemberId === null && conversation.kind !== "group") {
    return `Message #${title}`;
  }
  return org === null ? `Message ${title}` : `Message ${title} (${org})`;
};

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
  const { me, members, now, orgs, plan } = useChatDirectory();
  const dmOrg =
    conversation.dmMemberId === null
      ? null
      : externalOrg(members.get(conversation.dmMemberId), orgsById(orgs));
  const provider = useServiceLabel();
  const title = conversationTitle(conversation, members);
  const authors = authorsOf(content.messages);
  const { faces, listed } = useConversationMembers(conversation, authors);
  const pending = usePendingMessages(conversation.id, null, content.messages);
  const [tabActions, setTabActions] = useState<HTMLElement | null>(null);
  const search = useSearch({ strict: false });
  const panel = conversationPanel(search);
  const itemPane = sidePaneItem(taskItemOf(search), panel);
  const messageId = search.message;
  useTypingClearsOnMessage(conversation.id, null, content.messages);
  const messageActions = useMessageActions();
  const editLast = () => {
    const own = content.messages.findLast(
      (message) => message.deletedAt === null && isOwnMessage(message, me)
    );
    if (own !== undefined) {
      messageActions?.store.set({ editing: { message: own, place: "stream" } });
    }
  };
  const Header = CONVERSATION_HEADER[conversation.kind];
  const footer = (
    <>
      <LinkedHistoryNotice content={content} conversation={conversation} />
      <ComposerSlot className="px-6 pt-2" conversation={conversation}>
        <ChannelComposer
          conversation={conversation}
          key={conversation.id}
          onEditLast={editLast}
          placeholder={placeholderFor(conversation, title, dmOrg?.name ?? null)}
        />
      </ComposerSlot>
    </>
  );
  useChatKeymap({
    conversation,
    messages: content.messages,
    threadOpen: thread !== null,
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
          <Header
            conversation={conversation}
            memberCount={content.memberCount}
            memberIds={faces}
          />
        </WithMembers>
        <ConversationTabsBar
          conversation={conversation}
          onActions={setTabActions}
          panel={panel}
        />
        {panel.kind === "messages" ? (
          <>
            <TabActionsSlot value={tabActions}>
              <BackToTodo conversationId={conversation.id} />
            </TabActionsSlot>
            {content.failure && content.messages.length === 0 ? (
              <div className="flex min-h-0 flex-1 items-start p-6">
                <InlineError
                  error={content.failure.error}
                  onRetry={content.failure.retry}
                  subject="messages"
                />
              </div>
            ) : (
              <MessageStream
                autoRead={{
                  cursor: content.readCursor,
                  enabled: canMarkRead(messageId, content.loading, panel.kind),
                  messages: content.messages,
                }}
                backfilling={content.backfilling}
                conversation={conversation}
                footer={footer}
                hasOlder={content.hasOlder || content.loading}
                historyCut={content.historyCut}
                intro={
                  <>
                    {plan === "free" && provider !== null ? (
                      <HistoryLimitLine provider={provider} />
                    ) : null}
                    <ConversationIntro
                      conversation={conversation}
                      memberIds={authors}
                    />
                  </>
                }
                items={withoutOpenDay(
                  streamItems(
                    [...content.messages, ...pending.messages],
                    content.readCursor,
                    me,
                    now
                  ),
                  content.hasOlder
                )}
                loading={content.loading}
                older={content.older}
                pending={pending.entries}
                provider={provider}
                targetMessage={search.thread ?? messageId}
              />
            )}
            {content.failure && content.messages.length === 0 ? footer : null}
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
