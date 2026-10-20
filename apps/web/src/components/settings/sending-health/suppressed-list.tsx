import type { SuppressedRecipient } from "@avazal/schema/deliverability";
import { formatDate } from "@avazal/ui/lib/format-date";

export function SuppressedList({
  recipients,
  showMailbox,
}: {
  readonly recipients: readonly SuppressedRecipient[];
  readonly showMailbox: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="max-w-[520px] text-ink-body text-xs leading-5">
        These addresses bounced, so Avazal won't send to them again.
      </p>
      <ul
        aria-label="Suppressed recipients"
        className="flex flex-col overflow-clip rounded-md border border-border"
      >
        {recipients.map((recipient) => (
          <li
            className="flex min-h-9 items-center gap-4 border-border border-b px-3 py-2.5 last:border-b-0"
            key={`${recipient.mailbox}:${recipient.address}`}
          >
            <code className="min-w-0 flex-1 truncate font-mono text-ink-body text-xs leading-4">
              {recipient.address}
            </code>
            {showMailbox ? (
              <span className="hidden truncate text-ink-faint text-xs leading-4 sm:block">
                {recipient.mailbox}
              </span>
            ) : null}
            <span className="shrink-0 text-ink-faint text-xs tabular-nums leading-4">
              Bounced {formatDate(recipient.suppressedAt)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
