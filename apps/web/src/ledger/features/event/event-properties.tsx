import type { EventView } from "@/ledger/api/contract/event";
import type { SourceSummary } from "@/ledger/api/contract/source";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { ChainProperty } from "@/ledger/features/chains/chain-property";
import { ChainPropertyValue } from "@/ledger/features/chains/chain-property-value";
import { EventFields } from "@/ledger/features/event/event-fields";
import { factStamp } from "@/ledger/features/timeline/timeline-time";

export function EventProperties({
  event,
  source,
}: {
  readonly event: EventView;
  readonly source: SourceSummary;
}) {
  return (
    <div className="flex flex-col">
      <ChainProperty label="Source">
        <div className="flex items-center gap-1.75">
          <SourceIcon kind={source.kind} size={14} />
          <ChainPropertyValue>{source.name}</ChainPropertyValue>
        </div>
      </ChainProperty>
      <EventFields event={event} />
      <ChainProperty label="Occurred">
        <ChainPropertyValue>{factStamp(event.occurredAt)}</ChainPropertyValue>
      </ChainProperty>
      <ChainProperty label="Received">
        <ChainPropertyValue>{factStamp(event.receivedAt)}</ChainPropertyValue>
      </ChainProperty>
    </div>
  );
}
