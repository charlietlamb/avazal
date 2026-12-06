import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { TimelineActor } from "@/ledger/features/timeline/timeline-actor";
import { eventActorName } from "@/ledger/features/timeline/timeline-event-actor";
import { TimelineEventDetail } from "@/ledger/features/timeline/timeline-event-detail";
import { eventPhrase } from "@/ledger/features/timeline/timeline-event-phrase";
import { TimelinePhrase } from "@/ledger/features/timeline/timeline-phrase";
import { TimelineRail } from "@/ledger/features/timeline/timeline-rail";
import { dayAndTime } from "@/ledger/lib/format-time";

export function TimelineLine({
  event,
  events,
  first,
  last,
  stamp,
  terminal,
}: {
  readonly event: EventView;
  readonly events: readonly EventView[];
  readonly first: boolean;
  readonly last: boolean;
  readonly stamp: string;
  readonly terminal?: ChainState;
}) {
  const name = eventActorName(event);
  const segments = eventPhrase(event, events);
  return (
    <li className="flex">
      <time
        className={cn(
          "w-21 shrink-0 pt-2.5 font-mono text-xs/4 max-sm:hidden",
          terminal ? "text-ink-muted" : "text-ink-faint"
        )}
        dateTime={event.occurredAt}
        title={dayAndTime(event.occurredAt)}
      >
        {stamp}
      </time>
      <TimelineRail first={first} last={last} terminal={terminal} />
      <div className="flex min-w-0 grow basis-0 flex-col pt-1.5 pb-4 pl-3.5">
        <Link
          className="-mx-1.5 flex h-6 min-w-0 items-center gap-1.75 rounded-md px-1.5 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
          search={{ open: event.id }}
          to="/"
        >
          <TimelineActor event={event} />
          <span
            className="min-w-0 grow basis-0 truncate text-sm/5"
            title={[name, ...segments.map(({ text }) => text)].join(" ")}
          >
            <span className="inline-block max-w-40 truncate align-bottom font-medium text-ink max-sm:max-w-24">
              {name}
            </span>
            <TimelinePhrase segments={segments} />
          </span>
        </Link>
        <TimelineEventDetail event={event} />
      </div>
    </li>
  );
}
