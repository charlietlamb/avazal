import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { plural } from "@avazal/ui/lib/text/plural";
import { monthDay } from "@avazal/ui/lib/time/time-label";
import { MessageAvatar } from "@/components/mail/message/message-avatar";

const AVATARS = 3;

const distinctSenders = (messages: readonly ThreadMessage[]) =>
  [
    ...new Map(
      messages.map((message) => [message.fromEmail.toLowerCase(), message])
    ).values(),
  ].slice(0, AVATARS);

const dateRange = (messages: readonly ThreadMessage[]) => {
  const first = monthDay(messages[0]?.sentAt ?? 0);
  const last = monthDay(messages.at(-1)?.sentAt ?? 0);
  return first === last ? first : `${first} – ${last}`;
};

export function MessageFold({
  messages,
  onExpand,
}: {
  readonly messages: readonly ThreadMessage[];
  readonly onExpand: () => void;
}) {
  return (
    <button
      className={`my-2 mr-4 ml-14 flex h-9 cursor-pointer items-center gap-2.5 self-start rounded-lg pr-2.5 pl-2 outline-none ring-[0.5px] ring-tab-edge ring-inset transition-colors duration-control ease-out hover:bg-alpha-4 ${FOCUS_RING}`}
      data-fold=""
      onClick={onExpand}
      type="button"
    >
      <span className="flex">
        {distinctSenders(messages).map((message) => (
          <MessageAvatar
            className="not-first:-ml-1 ring-2 ring-background"
            key={message.fromEmail}
            message={message}
            size={20}
          />
        ))}
      </span>
      <span className="font-medium text-ink text-label leading-4.5">
        {plural(messages.length, "more message")}
      </span>
      <span className="text-ink-faint text-xs leading-4">
        {dateRange(messages)}
      </span>
    </button>
  );
}
