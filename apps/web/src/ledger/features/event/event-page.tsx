import { useSuspenseQuery } from "@tanstack/react-query";
import { Panel } from "@/ledger/components/panel/panel";
import { EventActions } from "@/ledger/features/event/event-actions";
import { EventChain } from "@/ledger/features/event/event-chain";
import { EventHeading } from "@/ledger/features/event/event-heading";
import { EventMessage } from "@/ledger/features/event/event-message";
import { EventPayload } from "@/ledger/features/event/event-payload";
import { EventProperties } from "@/ledger/features/event/event-properties";
import { EventSuggestions } from "@/ledger/features/event/event-suggestions";
import { eventKind } from "@/ledger/features/event/event-title";
import { useSourceOf } from "@/ledger/features/log/use-log-events";
import { eventOptions } from "@/ledger/queries/log-queries";

export function EventPage({ eventId }: { readonly eventId: string }) {
  const { data: event } = useSuspenseQuery(eventOptions(eventId));
  const source = useSourceOf()(event);
  return (
    <Panel>
      <Panel.Header title={eventKind(event)}>
        <Panel.DetailActions />
      </Panel.Header>
      <div className="grid min-h-0 grow basis-0 content-start overflow-y-auto lg:grid-cols-[minmax(0,1fr)_--spacing(75)] lg:grid-rows-[auto_1fr] lg:content-stretch">
        <div className="px-(--panel-inset) pt-9">
          <EventHeading
            className="text-heading/7.5 tracking-heading"
            event={event}
          />
        </div>
        <aside className="flex flex-col gap-5 px-6 py-7 max-lg:px-(--panel-inset) max-lg:pb-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:shadow-[inset_0.5px_0_0_var(--color-border-subtle)]">
          <EventProperties event={event} source={source} />
          <EventActions event={event} source={source} />
        </aside>
        <div className="flex min-w-0 flex-col gap-8 px-(--panel-inset) pt-8 pb-10">
          <EventMessage event={event} />
          <EventChain event={event} />
          <EventSuggestions event={event} />
          <EventPayload event={event} />
        </div>
      </div>
    </Panel>
  );
}
