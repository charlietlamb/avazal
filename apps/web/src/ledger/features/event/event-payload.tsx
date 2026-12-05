import { JsonBlock } from "@avazal/ui/components/code/json-block";
import type { EventView } from "@/ledger/api/contract/event";

export function EventPayload({ event }: { readonly event: EventView }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-medium text-ink-muted text-label/4.5">Payload</h3>
      <JsonBlock value={event} />
    </section>
  );
}
