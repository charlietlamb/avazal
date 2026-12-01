import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { useState } from "react";
import { MessageDay } from "@/components/mail/message/message-day";
import { MessageEntry } from "@/components/mail/message/message-entry";
import { MessageFold } from "@/components/mail/message/message-fold";
import type { Owner } from "@/mail/people";
import { threadStream } from "@/mail/reader/thread-stream";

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
  const [expanded, setExpanded] = useState(false);
  const newestId = messages.at(-1)?.id;
  return (
    <div className="flex flex-col" data-messages>
      {threadStream({ expanded, messages, now, owner }).map((item) => {
        switch (item.kind) {
          case "day":
            return <MessageDay key={`day:${item.key}`} label={item.label} />;
          case "fold":
            return (
              <MessageFold
                key={`fold:${item.key}`}
                messages={item.messages}
                onExpand={() => setExpanded(true)}
              />
            );
          default:
            return (
              <MessageEntry
                key={item.message.id}
                message={item.message}
                newest={item.message.id === newestId}
                owner={owner}
                previous={item.previous}
                recipients={item.recipients}
                sending={sendingIds.has(item.message.id)}
              />
            );
        }
      })}
    </div>
  );
}
