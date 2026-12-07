import type { EventView } from "@/ledger/api/contract/event";
import { EventText } from "@/ledger/features/event/event-text";
import { SharedMessage } from "@/ledger/features/event/shared-message";

export function EventMessage({ event }: { readonly event: EventView }) {
  if (!(event.text || event.shared?.length)) {
    return null;
  }
  return (
    <section
      aria-label="Message"
      className="flex flex-col gap-3 rounded-md bg-fill-card p-4 shadow-[inset_0_0_0_0.5px_var(--color-line-strong)]"
    >
      {event.text ? <EventText event={event} text={event.text} /> : null}
      {event.shared?.map((message) => (
        <SharedMessage
          key={`${message.link}:${message.text}`}
          message={message}
        />
      ))}
    </section>
  );
}
