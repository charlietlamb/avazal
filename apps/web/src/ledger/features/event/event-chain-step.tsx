import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { EventView } from "@/ledger/api/contract/event";
import {
  CHAIN_STEP_ROW,
  EventChainLine,
} from "@/ledger/features/event/event-chain-line";

export function EventChainStep({
  current,
  event,
  events,
}: {
  readonly current: boolean;
  readonly event: EventView;
  readonly events: readonly EventView[];
}) {
  return (
    <Link
      aria-current={current ? "true" : undefined}
      className={cn(CHAIN_STEP_ROW, current && "bg-alpha-4")}
      search={({ view, ...prev }) => ({
        ...prev,
        open: event.id,
        view: view === "chains" ? view : undefined,
      })}
      to="/"
    >
      <EventChainLine current={current} event={event} events={events} />
    </Link>
  );
}
