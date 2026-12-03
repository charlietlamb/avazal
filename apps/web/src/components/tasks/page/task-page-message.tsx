import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { ArrowUpRightIcon } from "@phosphor-icons/react";
import { sharedMessageTime } from "@/chat/messages/shared-message-content";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { RichTextView } from "@/components/chat/rich-text";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useRefMessage } from "@/components/tasks/messages/use-ref-message";
import { openOutside } from "@/lib/links/open-outside";

const BAR = "h-2.5 rounded-tile bg-chip";
const ACTION =
  "-mr-2 flex h-6 shrink-0 items-center gap-1 rounded-sm px-2 font-medium text-ink-muted text-xs leading-4 outline-none hover:bg-alpha-4 hover:text-ink focus-visible:bg-alpha-4";

function MessageBody({ refValue }: { readonly refValue: TaskRef }) {
  const { now } = useChatDirectory();
  const { error, loading, message, retry, speaker } = useRefMessage(refValue);
  if (loading) {
    return (
      <div aria-busy className="flex gap-2">
        <span className="size-5 shrink-0 rounded-item bg-chip" />
        <span className="flex flex-1 flex-col">
          <span className="flex h-5 items-center">
            <span className={`${BAR} w-24`} />
          </span>
          <span className="flex h-5 items-center">
            <span className={`${BAR} w-full`} />
          </span>
        </span>
      </div>
    );
  }
  if (error) {
    return (
      <p className="flex min-h-5 items-center gap-2 text-ink-muted text-label leading-5">
        <span role="alert">Couldn’t load this message.</span>
        <button
          className="rounded-xs font-medium text-ink-body outline-none hover:text-ink focus-visible:text-ink"
          onClick={retry}
          type="button"
        >
          Retry
        </button>
      </p>
    );
  }
  if (message === null || speaker === null) {
    return (
      <p className="text-ink-muted text-label leading-5">
        This message was deleted.
      </p>
    );
  }
  return (
    <div className="flex gap-2" data-design="todo-page-message-body">
      <ChatAvatar size="sm" speaker={speaker} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2">
          <span className="truncate font-medium text-ink-body text-label leading-5">
            {speaker.name}
          </span>
          <time
            className="shrink-0 text-ink-faint text-xs leading-4"
            dateTime={message.sentAt.toISOString()}
          >
            {sharedMessageTime(message.sentAt, now)}
          </time>
        </span>
        <RichTextView
          className="text-ink-body text-label leading-5"
          content={message.content}
        />
      </div>
    </div>
  );
}

export function TaskPageMessage({
  name,
  refValue,
}: {
  readonly name: string;
  readonly refValue: TaskRef;
}) {
  return (
    <section
      aria-label={name}
      className="flex flex-col gap-1"
      data-design="todo-page-message"
    >
      <div className="flex h-8 shrink-0 items-center gap-2">
        <h3 className="font-medium text-ink-muted text-xs leading-4">{name}</h3>
        <span className="flex-1" />
        <button
          className={ACTION}
          onClick={() => openOutside(refValue.url)}
          type="button"
        >
          Open in Slack
          <ArrowUpRightIcon className="size-2.75" weight="bold" />
        </button>
      </div>
      <MessageBody refValue={refValue} />
    </section>
  );
}
