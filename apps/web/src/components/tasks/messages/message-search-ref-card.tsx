import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { Button } from "@avazal/ui/components/buttons/button";
import { sharedMessageTime } from "@/chat/messages/shared-message-content";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { MessageRef } from "@/components/chat/message-ref/message-ref";
import { RichTextView } from "@/components/chat/rich-text";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useRefMessage } from "@/components/tasks/messages/use-ref-message";
import { openOutside } from "@/lib/links/open-outside";

export function MessageSearchRefCard({
  refValue,
  onOpen,
}: {
  readonly refValue: TaskRef;
  readonly onOpen?: (newTab: boolean) => void;
}) {
  const { now } = useChatDirectory();
  const { error, loading, message, retry, speaker } = useRefMessage(refValue);
  if (loading) {
    return <MessageRef.Skeleton size="compact" />;
  }
  if (error) {
    return (
      <MessageRef size="compact">
        <p className="text-ink-muted text-label" role="alert">
          Couldn’t load this message.
        </p>
        <Button onClick={retry} size="mail" variant="quiet">
          Retry message
        </Button>
      </MessageRef>
    );
  }
  if (message === null || speaker === null) {
    return (
      <MessageRef.Notice href={refValue.url} reason="deleted" size="compact" />
    );
  }
  return (
    <MessageRef data-design="todo-message-card" size="compact">
      <MessageRef.Open
        onClick={(event) =>
          onOpen === undefined
            ? openOutside(message.url)
            : onOpen(event.metaKey || event.ctrlKey)
        }
      />
      <MessageRef.Content>
        <span className="flex h-5 min-w-0 items-center gap-1.5 text-label leading-5">
          <ChatAvatar size="xs" speaker={speaker} />
          <span className="truncate font-medium text-ink">{speaker.name}</span>
          <span className="min-w-0 truncate text-ink-faint">
            in {message.channelName ?? "Slack"}
          </span>
          <time
            className="shrink-0 text-ink-faint text-xs"
            dateTime={message.sentAt.toISOString()}
          >
            {sharedMessageTime(message.sentAt, now)}
          </time>
        </span>
        <MessageRef.Body>
          <RichTextView content={message.content} />
        </MessageRef.Body>
      </MessageRef.Content>
    </MessageRef>
  );
}
