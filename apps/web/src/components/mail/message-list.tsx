import { MessageExpanded } from "@/components/mail/message-expanded";
import { MessageFoldRow } from "@/components/mail/message-fold-row";
import { MessageNewDivider } from "@/components/mail/message-new-divider";
import { MessageRow } from "@/components/mail/message-row";
import type { MessageEntry } from "@/mail/message-layout";

const entryKey = (entry: MessageEntry) => {
  switch (entry.kind) {
    case "fold":
      return "fold";
    case "new":
      return "new";
    default:
      return entry.message.id;
  }
};

export function MessageList({
  entries,
}: {
  readonly entries: readonly MessageEntry[];
}) {
  return (
    <div className="flex flex-col border-border border-y">
      {entries.map((entry, index) => {
        const key = entryKey(entry);
        switch (entry.kind) {
          case "fold":
            return <MessageFoldRow key={key} messages={entry.messages} />;
          case "new":
            return <MessageNewDivider key={key} />;
          case "collapsed":
            return (
              <MessageRow
                beforeDivider={entries[index + 1]?.kind === "new"}
                key={key}
                message={entry.message}
              />
            );
          default:
            return (
              <MessageExpanded
                afterDivider={entries[index - 1]?.kind === "new"}
                key={key}
                message={entry.message}
              />
            );
        }
      })}
    </div>
  );
}
