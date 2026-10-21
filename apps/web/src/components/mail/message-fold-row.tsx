import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { CaretUpDownIcon } from "@phosphor-icons/react";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { foldSummary, messageSender } from "@/mail/people";

export function MessageFoldRow({
  messages,
  onUnfold,
  thread,
}: {
  readonly messages: readonly ThreadMessage[];
  readonly onUnfold: () => void;
  readonly thread: readonly ThreadMessage[];
}) {
  const { count, people, range } = foldSummary(messages, thread);
  return (
    <button
      aria-label={`Show ${count} messages`}
      className="-mx-1.5 flex h-7 shrink-0 cursor-pointer items-center gap-2.5 rounded-sm bg-fill-fold px-1.5 text-left outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-ring/40"
      data-design="fold-row"
      data-message="fold"
      onClick={onUnfold}
      type="button"
    >
      <span className="flex size-4 shrink-0 items-center justify-center rounded-[3px] border-[0.5px] border-ring-line">
        <CaretUpDownIcon className="size-2.5 text-icon" weight="bold" />
      </span>
      <span className="w-26 shrink-0 font-medium text-[13px] text-ink-body leading-4">
        {count}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-1">
        {people.map((message) => (
          <ContactAvatar
            className="rounded-[3px]"
            email={message.fromEmail}
            key={message.fromEmail}
            name={messageSender(message)}
            owner={message.fromOwner}
            size="xs"
          />
        ))}
      </span>
      <span className="shrink-0 text-ink-subtle text-xs leading-4">
        {range}
      </span>
    </button>
  );
}
