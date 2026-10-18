import type { Thread } from "@avazal/schema/mail";
import { ClockIcon } from "@phosphor-icons/react";
import { counterpart, firstName, pluralDays } from "@/mail/follow-up-waiting";
import { mailClient } from "@/mail/mail-queries";
import { daysBetween } from "@/mail/mail-time";

export function WaitingLine({ thread }: { readonly thread: Thread }) {
  const waiting = thread.waiting;
  if (!waiting) {
    return null;
  }
  const name = firstName(counterpart(thread, mailClient.self));
  const days = daysBetween(waiting.since, mailClient.now());
  return (
    <div className="flex items-center gap-2.5 text-[13px] leading-4">
      <ClockIcon className="size-3.5 shrink-0 text-ink-muted" />
      <span className="text-ink-secondary">
        Waiting on {name} for {pluralDays(days)}
      </span>
      {waiting.typicalReply ? (
        <span className="text-ink-faint">· {waiting.typicalReply}</span>
      ) : null}
    </div>
  );
}
