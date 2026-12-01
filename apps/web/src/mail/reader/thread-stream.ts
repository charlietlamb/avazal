import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { dayKey, dayLabel } from "@avazal/ui/lib/time/time-label";
import { type Owner, recipientLine, recipientsChanged } from "@/mail/people";

export type StreamItem =
  | { readonly kind: "day"; readonly key: string; readonly label: string }
  | {
      readonly kind: "fold";
      readonly key: string;
      readonly messages: readonly ThreadMessage[];
    }
  | {
      readonly kind: "message";
      readonly message: ThreadMessage;
      readonly previous: ThreadMessage | null;
      readonly recipients: string | null;
    };

const OPEN_AT_START = 1;
const OPEN_AT_END = 2;
const FOLD_MIN = 4;

const foldRange = (count: number, expanded: boolean) =>
  expanded || count - OPEN_AT_START - OPEN_AT_END < FOLD_MIN
    ? null
    : { start: OPEN_AT_START, end: count - OPEN_AT_END };

export const threadStream = ({
  expanded = false,
  messages,
  now,
  owner,
  timeZone,
}: {
  readonly expanded?: boolean;
  readonly messages: readonly ThreadMessage[];
  readonly now: Date;
  readonly owner: Owner;
  readonly timeZone?: string;
}): readonly StreamItem[] => {
  const fold = foldRange(messages.length, expanded);
  return messages.flatMap((message, index): StreamItem[] => {
    if (fold && index >= fold.start && index < fold.end) {
      return index === fold.start
        ? [
            {
              kind: "fold",
              key: message.id,
              messages: messages.slice(fold.start, fold.end),
            },
          ]
        : [];
    }
    const previous = messages[index - 1];
    const key = dayKey(message.sentAt, timeZone);
    const entry: StreamItem = {
      kind: "message",
      message,
      previous: previous ?? null,
      recipients: recipientsChanged(previous, message)
        ? recipientLine(message, owner)
        : null,
    };
    const afterFold = index === fold?.end;
    if (
      !afterFold &&
      previous &&
      dayKey(previous.sentAt, timeZone) === key
    ) {
      return [entry];
    }
    return [
      { kind: "day", key, label: dayLabel(message.sentAt, now, timeZone) },
      entry,
    ];
  });
};
