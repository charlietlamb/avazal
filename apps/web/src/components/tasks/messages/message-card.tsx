import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { skipToken, useQuery } from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import { repliesQuery } from "@/chat/data/chat-queries";
import { speakerOf } from "@/chat/directory/chat-directory";
import { MessageRef } from "@/components/chat/message-ref/message-ref";
import { RichTextView } from "@/components/chat/rich-text";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { messageSearchLocalState } from "@/components/tasks/messages/message-search-local-state";
import { MessageSearchRefCard } from "@/components/tasks/messages/message-search-ref-card";
import { useLinkedMessage } from "@/components/tasks/messages/use-linked-message";
import { desktop } from "@/lib/desktop/desktop";
import { importLinkedMessage } from "@/tasks/links/linked-import";

const DESIGN = "todo-message-card";

export function MessageCard({
  onOpen,
  refValue,
}: {
  readonly onOpen: (newTab: boolean) => void;
  readonly refValue: TaskRef;
}) {
  const { members, workspaceId } = useChatDirectory();
  const { conversation, messageId } = useLinkedMessage(refValue);
  const thread = useQuery({
    ...repliesQuery(workspaceId, conversation?.id ?? null, messageId),
    enabled: conversation !== undefined && messageId !== null,
    retry: false,
  });
  const importable =
    thread.isError && desktop !== null && conversation !== undefined;
  const imported = useQuery({
    queryKey: chatKeys.threadImport(
      conversation?.externalId ?? null,
      messageId
    ),
    queryFn:
      importable && messageId !== null
        ? async () => {
            await importLinkedMessage(conversation, messageId);
            await thread.refetch();
            return true;
          }
        : skipToken,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  if (conversation === undefined) {
    return <MessageSearchRefCard refValue={refValue} />;
  }
  if (messageId === null) {
    return <MessageRef.Notice reason="deleted" size="compact" />;
  }
  if (thread.data === undefined) {
    return messageSearchLocalState({
      failed: thread.isError,
      importable,
      importing: imported.isPending || imported.isFetching,
    }) === "remote" ? (
      <MessageSearchRefCard refValue={refValue} />
    ) : (
      <MessageRef.Skeleton size="compact" />
    );
  }
  const message = thread.data.root;
  return (
    <MessageRef data-design={DESIGN} size="compact">
      <MessageRef.Open
        onClick={(event) => onOpen(event.metaKey || event.ctrlKey)}
      />
      <MessageRef.Content>
        <MessageRef.Header
          conversation={conversation}
          openable
          sentAt={message.sentAt}
          speaker={speakerOf(message.author, members)}
        />
        <MessageRef.Body>
          <RichTextView content={message.content} />
        </MessageRef.Body>
      </MessageRef.Content>
    </MessageRef>
  );
}
