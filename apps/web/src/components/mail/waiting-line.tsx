import type { Waiting } from "@avazal/schema/mail-ai";
import { ClockIcon } from "@phosphor-icons/react";
import { daysBetween, pluralDays, typicalReply } from "@/mail/mail-time";

export function WaitingLine({
  name,
  now,
  waiting,
}: {
  readonly name: string;
  readonly now: Date;
  readonly waiting: Waiting;
}) {
  const habit = typicalReply(waiting.typicalReplyHours);
  return (
    <div className="flex items-center gap-2.5 text-[13px] leading-4">
      <ClockIcon className="size-3.5 shrink-0 text-ink-muted" />
      <span className="text-ink-secondary">
        Waiting on {name} for {pluralDays(daysBetween(waiting.since, now))}
      </span>
      {habit ? <span className="text-ink-faint">· {habit}</span> : null}
    </div>
  );
}
