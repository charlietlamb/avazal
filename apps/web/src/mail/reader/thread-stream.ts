import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { dayKey, dayLabel } from "@avazal/ui/lib/time/time-label";
import { type Owner, recipientLine, recipientsChanged } from "@/mail/people";

export type StreamItem =
  | { readonly kind: "day"; readonly key: string; readonly label: string }
  | {
      readonly kind: "message";
      readonly message: ThreadMessage;
      readonly recipients: string | null;
    };

export const threadStream = ({
  messages,
  now,
  owner,
  timeZone,
}: {
  readonly messages: readonly ThreadMessage[];
  readonly now: Date;
  readonly owner: Owner;
  readonly timeZone?: string;
}): readonly StreamItem[] =>
  messages.flatMap((message, index): StreamItem[] => {
    const previous = messages[index - 1];
    const key = dayKey(message.sentAt, timeZone);
    const entry: StreamItem = {
      kind: "message",
      message,
      recipients: recipientsChanged(previous, message)
        ? recipientLine(message, owner)
        : null,
    };
    if (previous && dayKey(previous.sentAt, timeZone) === key) {
      return [entry];
    }
    return [
      { kind: "day", key, label: dayLabel(message.sentAt, now, timeZone) },
      entry,
    ];
  });
