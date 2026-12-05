import { cn } from "@avazal/ui/lib/utils";
import type { EventView } from "@/ledger/api/contract/event";
import { EventByline } from "@/ledger/features/event/event-byline";
import { eventTitle } from "@/ledger/features/event/event-title";

export function EventHeading({
  event,
  className,
}: {
  readonly event: EventView;
  readonly className: string;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <h2 className={cn("wrap-anywhere font-semibold text-ink", className)}>
        {eventTitle(event)}
      </h2>
      <EventByline event={event} />
    </div>
  );
}
