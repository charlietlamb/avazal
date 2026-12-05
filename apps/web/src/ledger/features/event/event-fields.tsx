import type { EventView } from "@/ledger/api/contract/event";
import { ChainProperty } from "@/ledger/features/chains/chain-property";
import { eventFields } from "@/ledger/features/log/event-fields";
import { LogFieldValue } from "@/ledger/features/log/log-field-value";

export function EventFields({ event }: { readonly event: EventView }) {
  return eventFields(event).map((field) => (
    <ChainProperty key={field.label} label={field.label}>
      <LogFieldValue field={field} />
    </ChainProperty>
  ));
}
