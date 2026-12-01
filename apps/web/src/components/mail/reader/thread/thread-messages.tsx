import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { MessageDay } from "@/components/mail/message/message-day";
import { MessageEntry } from "@/components/mail/message/message-entry";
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
  const newestId = messages.at(-1)?.id;
  return (
    <div className="flex flex-col" data-messages>
      {threadStream({ messages, now, owner }).map((item) =>
        item.kind === "day" ? (
          <MessageDay key={`day:${item.key}`} label={item.label} />
        ) : (
          <MessageEntry
            key={item.message.id}
            message={item.message}
            newest={item.message.id === newestId}
            owner={owner}
            recipients={item.recipients}
            sending={sendingIds.has(item.message.id)}
          />
        )
      )}
    </div>
  );
}
