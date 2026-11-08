import type { SuppressedRecipient } from "@avazal/schema/mail/sending/deliverability";
import { List } from "@avazal/ui/components/list/list";
import { shortDate } from "@avazal/ui/lib/time/time-label";

export function SuppressedList({
  recipients,
  showMailbox,
}: {
  readonly recipients: readonly SuppressedRecipient[];
  readonly showMailbox: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="max-w-130 text-ink-muted text-xs leading-4">
        These addresses bounced, so Avazal won't send to them again.
      </p>
      <List aria-label="Suppressed recipients" density="card">
        {recipients.map((recipient) => (
          <List.Row
            className="min-h-9 gap-4"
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
              Bounced {shortDate(recipient.suppressedAt)}
            </span>
          </List.Row>
        ))}
      </List>
    </div>
  );
}
