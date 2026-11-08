import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { Fragment } from "react";
import { MessageExpanded } from "@/components/mail/message/message-expanded";
import { MessageFoldRow } from "@/components/mail/message/message-fold-row";
import { MessageRail } from "@/components/mail/message/message-rail";
import { MessageRow } from "@/components/mail/message/message-row";
import { MessageSolo } from "@/components/mail/message/message-solo";
import type { MessageEntry } from "@/mail/email/text/message-layout";
import { useMessageLayout } from "@/mail/email/text/use-message-layout";
import type { Owner } from "@/mail/people";

const entryKey = (entry: MessageEntry) =>
  entry.kind === "fold" ? "fold" : entry.message.id;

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
  const renderEntry = (entry: MessageEntry, railed: boolean) => {
    switch (entry.kind) {
      case "fold":
        return (
          <MessageFoldRow
            messages={entry.messages}
            onUnfold={() => unfold(entry.messages[0]?.id ?? "fold")}
            thread={messages}
          />
        );
      case "collapsed":
        return (
          <MessageRow
            message={entry.message}
            now={now}
            onOpen={() => toggle(entry.message.id)}
          />
        );
      default:
        return (
          <MessageExpanded
            message={entry.message}
            newest={entry.message.id === newestId}
            now={now}
            onCollapse={
              entry.message.id === newestId
                ? undefined
                : () => toggle(entry.message.id)
            }
            owner={owner}
            railed={railed}
            sending={sendingIds.has(entry.message.id)}
          />
        );
    }
  };
  const last = layout.entries.length - 1;
  return (
    <div className="flex flex-col" data-messages>
      {layout.entries.map((entry, index) => (
        <Fragment key={entryKey(entry)}>
          {renderEntry(entry, index < last)}
          {index < last ? <MessageRail /> : null}
        </Fragment>
      ))}
    </div>
  );
}
