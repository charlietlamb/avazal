import type { Conversation } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatData } from "@/chat/data/chat-data";
import { placeholderThread } from "@/chat/view/placeholders";
import { ConversationScreen } from "@/components/chat/conversation/conversation-screen";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function ConversationView({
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
