import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { EventView } from "@/ledger/api/contract/event";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { eventPerson } from "@/ledger/features/log/event-person";
import { eventActorName } from "@/ledger/features/timeline/timeline-event-actor";
import { eventPhrase } from "@/ledger/features/timeline/timeline-event-phrase";
import { timelineStamp } from "@/ledger/features/timeline/timeline-time";

export const CHAIN_STEP_ROW =
  "flex h-8 w-full shrink-0 cursor-default items-center gap-2.5 rounded-compact pr-2 pl-1 text-left text-label/4.5 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4";

export function EventChainLine({
  children,
  current = false,
  event,
  events,
}: {
  readonly children?: ReactNode;
  readonly current?: boolean;
  readonly event: EventView;
  readonly events: readonly EventView[];
}) {
  const person = eventPerson(event);
  return (
    <>
      <div
        className={cn(
          "relative ml-0.5 size-2.25 shrink-0 rounded-full",
          current
            ? "bg-ink"
            : "bg-panel shadow-[inset_0_0_0_1.5px_var(--color-ink-subtle)]"
        )}
      />
      {person ? (
        <PersonAvatar person={person} size={16} />
      ) : (
        <div className="size-4 shrink-0" />
      )}
      <TruncatedText
        className={cn(
          "max-w-40 shrink-0 font-medium",
          current ? "text-ink" : "text-ink-body"
        )}
      >
        {eventActorName(event)}
      </TruncatedText>
      <TruncatedText className="grow basis-0 text-ink-muted">
        {eventPhrase(event, events)
          .map((segment) => segment.text)
          .join(" ")}
      </TruncatedText>
      {children}
      <time
        className={cn(
          "shrink-0 text-xs/4 tabular-nums",
          current ? "text-ink-muted" : "text-ink-faint"
        )}
        dateTime={event.occurredAt}
      >
        {timelineStamp(event.occurredAt)}
      </time>
    </>
  );
}
