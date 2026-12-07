import type { SharedMessage as Shared } from "@/ledger/api/contract/event";
import { SlackText } from "@/ledger/features/event/slack-text";

export function SharedMessage({ message }: { readonly message: Shared }) {
  return (
    <blockquote className="flex flex-col gap-1 py-0.5 pl-3 text-sm/5.25 shadow-[inset_2px_0_0_var(--color-line-strong)]">
      {message.author || message.link ? (
        <div className="flex items-center gap-2 text-label/4.5">
          {message.author ? (
            <span className="font-medium text-ink-body">{message.author}</span>
          ) : null}
          {message.link ? (
            <a
              className="text-ink-faint hover:text-ink-muted"
              href={message.link}
              rel="noreferrer"
              target="_blank"
            >
              View
            </a>
          ) : null}
        </div>
      ) : null}
      <SlackText className="text-ink-body" text={message.text} />
    </blockquote>
  );
}
