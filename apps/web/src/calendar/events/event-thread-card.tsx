import type { EventThread } from "@avazal/schema/calendar/api";
import { weekStamp } from "@avazal/ui/lib/time/time-label";
import { EnvelopeSimpleIcon } from "@phosphor-icons/react";
import { MailLink } from "@/components/mail/shell/mail-link";

export function EventThreadCard({
  now,
  thread,
}: {
  readonly now: Date;
  readonly thread: EventThread;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-medium text-ink-muted text-xs">From your inbox</h3>
      <MailLink
        className="flex flex-col gap-1 rounded-md px-3 py-2.5 shadow-line outline-none hover:bg-alpha-4 focus-visible:ring-1 focus-visible:ring-brand-text"
        go={{ thread: thread.id }}
      >
        <span className="flex items-center gap-2">
          <EnvelopeSimpleIcon className="size-3.5 shrink-0 text-icon" />
          <span className="min-w-0 flex-1 truncate font-medium text-ink text-label">
            {thread.subject}
          </span>
          <span className="shrink-0 text-ink-faint text-xs tabular-nums">
            {weekStamp(thread.lastMessageAt, now)}
          </span>
        </span>
        <span className="line-clamp-2 text-ink-muted text-xs leading-4.5">
          {thread.snippet}
        </span>
      </MailLink>
    </section>
  );
}
