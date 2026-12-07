import type { EventView } from "@/ledger/api/contract/event";
import { EventText } from "@/ledger/features/event/event-text";
import { SharedMessage } from "@/ledger/features/event/shared-message";
import { ThreadParent } from "@/ledger/features/event/thread-parent";

const parentOf = (event: EventView) =>
  typeof event.data?.parent === "string" ? event.data.parent : undefined;

const repliesOf = (event: EventView) => {
  const count = Number(event.data?.replyCount ?? 0);
  if (count === 0) {
    return;
  }
  return count === 1 ? "1 reply" : `${count} replies`;
};

export function EventMessage({ event }: { readonly event: EventView }) {
  const parent = parentOf(event);
  const replies = repliesOf(event);
  if (!(event.text || event.shared?.length)) {
    return null;
  }
  return (
    <section aria-label="Message" className="flex flex-col gap-3">
      {parent ? <ThreadParent subject={parent} /> : null}
      {event.text ? <EventText event={event} text={event.text} /> : null}
      {event.shared?.map((message) => (
        <SharedMessage
          key={`${message.link}:${message.text}`}
          message={message}
        />
      ))}
      {replies ? (
        <span className="text-ink-faint text-label/4.5">{replies}</span>
      ) : null}
    </section>
  );
}
