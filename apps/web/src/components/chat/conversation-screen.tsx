import type { Conversation, ReadCursor } from "@avazal/schema/chat";
import type { ThreadPage } from "@avazal/schema/chat-api";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { SidePane } from "@avazal/ui/components/side-pane";
import { useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { externalOrg, orgsById } from "@/chat/channel-admin";
import type { LoadFailure } from "@/chat/chat-data";
import { conversationTitle } from "@/chat/chat-directory";
import { conversationPanel } from "@/chat/chat-search-patches";
import { usePendingMessages } from "@/chat/composer/use-pending-messages";
import { useConversationMembers } from "@/chat/conversation-members";
import { isOwnMessage } from "@/chat/own-message";
import { streamItems } from "@/chat/stream-items";
import { sidePaneItem, taskItemOf, taskItemParam } from "@/chat/task-item";
import type { OlderMessages } from "@/chat/use-older-messages";
import { useTypingClearsOnMessage } from "@/chat/use-realtime";
import { BackToTodo } from "@/components/chat/back-to-todo";
import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/chat-context";
import { ChannelComposer } from "@/components/chat/composer/channel-composer";
import { ComposerSlot } from "@/components/chat/composer-slot";
import { CONVERSATION_HEADER } from "@/components/chat/conversation-header";
import { ConversationIntro } from "@/components/chat/conversation-intro";
import { ConversationNotice } from "@/components/chat/conversation-notice";
import { HistoryLimitLine } from "@/components/chat/history-limit-line";
import { LinkedHistoryNotice } from "@/components/chat/linked-history-notice";
import { useMessageActions } from "@/components/chat/message-actions-context";
import { MessageStream } from "@/components/chat/message-stream";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { ConversationPanelView } from "@/components/chat/tabs/conversation-panel-view";
import { ConversationTabsBar } from "@/components/chat/tabs/conversation-tabs-bar";
import { TabActionsSlot } from "@/components/chat/tabs/tab-actions-slot";
import { ThreadPane } from "@/components/chat/thread-pane";
import { useAutoRead } from "@/components/chat/use-auto-read";
import { useChatKeymap } from "@/components/chat/use-chat-keymap";
import { InlineError } from "@/components/errors/inline-error";
import { TaskItemPane } from "@/components/tasks/task-item-pane";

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
  caughtUp: boolean,
  loading: boolean,
  panel: string
) => !messageId && caughtUp && !loading && panel === "messages";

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
  const [caughtUp, setCaughtUp] = useState(true);
  const [tabActions, setTabActions] = useState<HTMLElement | null>(null);
  const search = useSearch({ strict: false });
  const panel = conversationPanel(search);
  const itemPane = sidePaneItem(taskItemOf(search), panel);
  const messageId = search.message;
  useAutoRead({
    conversationId: conversation.id,
    cursor: content.readCursor,
    enabled: canMarkRead(messageId, caughtUp, content.loading, panel.kind),
    messages: content.messages,
    threadRootId: null,
  });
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
        <ConversationNotice conversation={conversation} />
        {panel.kind === "messages" ? (
          <>
            <BackToTodo conversationId={conversation.id} />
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
                items={streamItems(
                  [...content.messages, ...pending.messages],
                  content.readCursor,
                  me,
                  now
                )}
                loading={content.loading}
                older={content.older}
                onCaughtUpChange={setCaughtUp}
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
