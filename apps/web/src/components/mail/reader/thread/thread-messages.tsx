import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { useState } from "react";
import { MessageDay } from "@/components/mail/message/message-day";
import { MessageEntry } from "@/components/mail/message/message-entry";
import { MessageFold } from "@/components/mail/message/message-fold";
import { OutgoingMessage } from "@/components/mail/sending/outgoing-message";
import type { Owner } from "@/mail/people";
import { threadStream } from "@/mail/reader/thread-stream";
import type { TrackedSend } from "@/mail/sending/send-phase";

export function ThreadMessages({
  messages,
  now,
  owner,
  outgoing,
}: {
  readonly messages: readonly ThreadMessage[];
  readonly now: Date;
  readonly owner: Owner;
  readonly outgoing: ReadonlyMap<string, TrackedSend>;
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
          default: {
            const send = outgoing.get(item.message.id);
            return send ? (
              <OutgoingMessage
                key={item.message.id}
                message={item.message}
                send={send}
              />
            ) : (
              <MessageEntry
                key={item.message.id}
                message={item.message}
                newest={item.message.id === newestId}
                owner={owner}
                previous={item.previous}
                recipients={item.recipients}
              />
            );
          }
        }
      })}
    </div>
  );
}
