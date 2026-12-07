import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { use } from "react";
import type { EventView } from "@/ledger/api/contract/event";
import {
  CHAIN_STEP_ROW,
  EventChainLine,
} from "@/ledger/features/event/event-chain-line";
import { EventPaneContext } from "@/ledger/features/event/event-pane-context";

export function EventChainStep({
  current,
  event,
  events,
}: {
  readonly current: boolean;
  readonly event: EventView;
  readonly events: readonly EventView[];
}) {
  const nav = use(EventPaneContext);
  const step = {
    "aria-current": current ? ("true" as const) : undefined,
    className: cn(CHAIN_STEP_ROW, "w-full text-left", current && "bg-alpha-4"),
    children: (
      <EventChainLine current={current} event={event} events={events} />
    ),
  };
  return nav ? (
    <button {...step} onClick={() => nav.open(event.id)} type="button" />
  ) : (
    <Link
      {...step}
      search={({ view, ...prev }) => ({
        ...prev,
        open: event.id,
        view: view === "chains" ? view : undefined,
      })}
      to="/"
    />
  );
}
