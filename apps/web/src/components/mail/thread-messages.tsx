import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { MessageExpanded } from "@/components/mail/message-expanded";
import { MessageFoldRow } from "@/components/mail/message-fold-row";
import { MessageRow } from "@/components/mail/message-row";
import { MessageSolo } from "@/components/mail/message-solo";
import { ParticipantsLine } from "@/components/mail/participants-line";
import type { MessageEntry } from "@/mail/message-layout";
import type { Owner } from "@/mail/people";
import { useMessageLayout } from "@/mail/use-message-layout";

export function ThreadMessages({
  messages,
  now,
  owner,
  sendingIds,
}: {
  readonly messages: readonly ThreadMessage[];
  readonly now: Date;
  readonly owner: Owner;
  readonly sendingIds: ReadonlySet<string>;
}) {
  const { layout, toggle, unfold } = useMessageLayout(messages);
  if (layout.kind === "solo") {
    return (
      <MessageSolo
        message={layout.message}
        now={now}
        owner={owner}
        sending={sendingIds.has(layout.message.id)}
      />
    );
  }
  const newestId = messages.at(-1)?.id;
  const renderEntry = (entry: MessageEntry) => {
    switch (entry.kind) {
      case "fold":
        return (
          <MessageFoldRow
            key="fold"
            messages={entry.messages}
            onUnfold={() => unfold(entry.messages[0]?.id ?? "fold")}
          />
        );
      case "collapsed":
        return (
          <MessageRow
            key={entry.message.id}
            message={entry.message}
            now={now}
            onOpen={() => toggle(entry.message.id)}
          />
        );
      default:
        return (
          <MessageExpanded
            key={entry.message.id}
            message={entry.message}
            newest={entry.message.id === newestId}
            now={now}
            onCollapse={
              entry.message.id === newestId
                ? undefined
                : () => toggle(entry.message.id)
            }
            owner={owner}
            sending={sendingIds.has(entry.message.id)}
          />
        );
    }
  };
  return (
    <>
      <ParticipantsLine messages={messages} />
      <div
        className="flex flex-col border-border border-y [&>section:not(:last-child)]:border-border [&>section:not(:last-child)]:border-b"
        data-messages
      >
        {layout.entries.map(renderEntry)}
      </div>
    </>
  );
}
